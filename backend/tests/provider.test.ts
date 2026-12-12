import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GenerateDesignRequestSchema } from '../src/schemas.js';

// Node runs this test file in an isolated process. All provider traffic is mocked.
process.env.AI_PROVIDER = 'groq';
process.env.GROQ_API_KEY = 'local-test-key';
const sample = GenerateDesignRequestSchema.parse(JSON.parse(readFileSync('examples/request.json', 'utf8')));

test('vision receives every reference and uses its description in the layout', async t => {
  const { generateDesign } = await import('../src/services/groq.js');
  const images = [1, 2, 3, 4].map(n => ({
    purpose: 'style-reference' as const, mimeType: 'image/png' as const, data: Buffer.from('image-' + n).toString('base64'),
  }));
  const bodies: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
    const body = String(init.body);
    bodies.push(body);
    const content = bodies.length === 1 ? 'Blue walls and oak flooring' : JSON.stringify({
      furniture: [{ catalogItemId: sample.catalogue[0].id, position: { x: 2.5, z: 3 } }],
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  const result = await generateDesign({ ...sample, images });
  assert.equal(result.imagesUsed, 4);
  assert.equal(bodies.length, 2);
  for (const image of images) assert.ok(bodies.some(body => body.includes('data:image/png;base64,' + image.data)));
  assert.ok(bodies[1].includes('Blue walls and oak flooring'));
});

test('fallback suggestions make zero provider requests even with a configured key', async t => {
  const { config } = await import('../src/config.js');
  const { suggestDesignImprovements } = await import('../src/services/groq.js');
  const provider = config.aiProvider;
  Object.assign(config, { aiProvider: 'fallback' });
  t.after(() => { Object.assign(config, { aiProvider: provider }); });
  const fetchMock = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected provider call'); });
  const result = await suggestDesignImprovements(sample, []);
  assert.equal(result.model, 'RoomWise Spatial Critic');
  assert.equal(fetchMock.mock.callCount(), 0);
});
