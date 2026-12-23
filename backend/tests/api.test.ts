import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { config } from '../src/config.js';
import { createApp } from '../src/app.js';
import { BACKEND_FURNITURE_CATALOG } from '../src/constants/catalog.js';

let server: http.Server;
let port: number;

test.before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        port = addr.port;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

test('speech API checks availability and rejects invalid or oversized recordings', async () => {
  const url = `http://127.0.0.1:${port}/api/speech`;
  const {available} = await (await fetch(url)).json();
  assert.equal(typeof available,'boolean');
  const send = (length:number) => fetch(url, {
    method:'POST', headers:{'Content-Type':'application/octet-stream'},body:Buffer.alloc(length),
  });
  assert.equal((await send(7001)).status,400);
  assert.equal((await send(32)).status,400);
  assert.equal((await send(530000)).status,413);
  const silence = await send(32000);
  if (available) assert.deepEqual(await silence.json(),{text:''});
  else assert.equal(silence.status,503);
});

test('API Integration: Health and Error Endpoints', async (t) => {
  await t.test('only the configured frontend and local development origins receive CORS access', async () => {
    const health = (origin: string) => fetch(`http://127.0.0.1:${port}/api/health`, { headers: { Origin: origin } });
    const local = 'http://127.0.0.1:3124';
    assert.equal((await health(local)).headers.get('access-control-allow-origin'), local);
    assert.equal((await health('https://example.invalid')).headers.get('access-control-allow-origin'), null);
  });
  await t.test('GET /api/health returns 200 with ok status and model', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { status: string; provider: string; model: string };
    assert.strictEqual(body.status, 'ok');
    assert.strictEqual(body.provider, config.aiProvider);
    assert.ok(body.model);
  });

  await t.test('GET /unknown-route returns 404 with structured JSON', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/nonexistent`);
    assert.strictEqual(res.status, 404);
    const body = (await res.json()) as { error: string };
    assert.strictEqual(body.error, 'Resource not found');
  });

  await t.test('POST /api/design/generate with invalid payload returns 400', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/design/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: { width: -1 } }),
    });
    assert.strictEqual(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.strictEqual(body.error, 'Invalid request body');
  });

  await t.test('POST /api/design/generate with malformed JSON returns 400', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/design/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"invalidJson',
    });
    assert.strictEqual(res.status, 400);
    const body = (await res.json()) as { error: string };
    assert.strictEqual(body.error, 'Malformed JSON request body');
  });
});

test('API Integration: Design Generation Flow', async (t) => {
  await t.test('POST /api/design/generate returns 200 with full layout and validation', async () => {
    const payload = {
      room: {
        width: 4.8,
        length: 5.2,
        height: 2.8,
        openings: [
          {
            type: 'door',
            wall: 'south',
            offsetFromCorner: 0.8,
            width: 0.9,
          },
        ],
      },
      preferences: {
        roomType: 'Home Office',
        style: 'Warm Minimalist',
        brief: 'Productive workspace with bookshelf and accent armchair',
        budget: 300000,
        currency: 'USD',
        maxFurnitureItems: 6,
      },
      catalogue: BACKEND_FURNITURE_CATALOG,
      images: [],
    };

    const res = await fetch(`http://127.0.0.1:${port}/api/design/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    assert.strictEqual(res.status, 200);
    const data = (await res.json()) as {
      design: { styleName: string; summary: string; furniture: Array<unknown>; palette: Array<unknown> };
      validation: { passed: boolean; requiresUserReview: boolean };
      meta: { model: string; generatedAt: string };
    };

    assert.ok(data.design, 'Response must include design');
    assert.ok(data.design.furniture.length > 0, 'Design must propose furniture items');
    assert.ok(data.design.palette.length > 0, 'Design must include color palette');
    assert.strictEqual(data.validation.requiresUserReview, true, 'Requires user review');
    assert.ok(data.meta.model, 'Meta must include model or fallback indicator');
  });
});

test('generation and suggestions reject openings beyond their wall', async () => {
  const payload = {
    room: { width: 5, length: 7, height: 3, openings: [{ type: 'door', wall: 'south', width: 1, offsetFromCorner: 50 }] },
    preferences: { roomType: 'Bedroom', style: 'Modern', brief: 'Plan a room' },
    catalogue: BACKEND_FURNITURE_CATALOG,
  };
  for (const action of ['generate', 'suggest']) {
    const response = await fetch('http://127.0.0.1:' + port + '/api/design/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    assert.equal(response.status, 400);
  }
});
