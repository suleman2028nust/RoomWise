import test from 'node:test';
import assert from 'node:assert/strict';
import { generateFallbackDesign, generateLocalDesign } from '../src/services/fallback.js';
import sharp from 'sharp';
import { validateGeometry, type OpeningDef } from '../src/geometry.js';
import { BACKEND_FURNITURE_CATALOG } from '../src/constants/catalog.js';
import type { GenerateDesignRequest } from '../src/schemas.js';

test('bedroom alternatives keep a bedside surface when the wide gap would cross a wall', () => {
  const request = makeBaseRequest('Bedroom', [
    { type: 'door', wall: 'south', offsetFromCorner: 0.6, width: 0.9 },
    { type: 'window', wall: 'north', offsetFromCorner: 1.4, width: 1.6 },
  ]);
  request.room.width = 4.5;
  request.catalogue = request.catalogue.map(item => {
    if (item.id === 'bed-queen-01') return { ...item, dimensions: { width: 1.7, depth: 2.1, height: 0.9 } };
    if (item.id === 'nightstand-01') return { ...item, dimensions: { width: 0.55, depth: 0.45, height: 0.6 } };
    return item;
  });
  for (const variation of [11, 15, 19]) {
    const { design } = generateFallbackDesign(request, variation);
    assert.ok(design.furniture.some(item => item.catalogItemId === 'nightstand-01'));
    assert.deepEqual(validateGeometry(design.furniture, request.room).issues, []);
  }
});

function makeBaseRequest(roomType: string, openings: OpeningDef[] = []): GenerateDesignRequest {
  return {
    room: {
      width: 5.0,
      length: 5.0,
      height: 2.8,
      openings,
    },
    preferences: {
      roomType,
      style: 'Warm Minimalist',
      brief: 'Spacious layout with natural light and clean corridors.',
      budget: 500000,
      currency: 'USD',
      maxFurnitureItems: 8,
    },
    catalogue: BACKEND_FURNITURE_CATALOG,
    images: [],
    currentFurniture: [],
    designMode: 'auto',
  };
}

async function samplePhoto(left: number, color: string, width = 18) {
  const data = await sharp({create: {width:48,height:48,channels:3,background:'#ece4dc'}})
    .composite([
      {input:{create:{width:48,height:10,channels:3,background:'#996644'}},left:0,top:38},
      {input:{create:{width,height:20,channels:3,background:color}},left,top:17},
    ]).png().toBuffer();
  return {purpose:'room-photo' as const, mimeType:'image/png' as const, data:data.toString('base64')};
}

test('local references guide room finishes, bed placement and size at a fixed variation', async () => {
  const req = makeBaseRequest('Bedroom');
  req.variation = 0;
  req.room.width = req.room.length = 6;
  const left = await samplePhoto(2, '#224488');
  const right = await samplePhoto(28, '#aa4422');
  const broad = await samplePhoto(3, '#224488',42);
  const invalid = {...left,data:'YWJj'};
  const a = await generateLocalDesign({...req,images:[left,invalid]});
  const b = await generateLocalDesign({...req,images:[right]});
  const c = await generateLocalDesign({...req,images:[broad]});
  assert.equal(a.imagesUsed,1);
  assert.match(a.design.designNotes.join(' '),/could not be read/);
  assert.equal(a.design.roomColors?.walls?.north,'#ece4dc');
  assert.equal(a.design.roomColors?.floor,'#996644');
  assert.equal(a.design.furniture[0].color,'#224488');
  assert.equal(b.design.furniture[0].color,'#aa4422');
  assert.ok(a.design.furniture[0].position.x < b.design.furniture[0].position.x);
  assert.notDeepEqual(a.design.furniture.map(f=>f.catalogItemId),c.design.furniture.map(f=>f.catalogItemId));
  const multi = await generateLocalDesign({...req,images:[left,right]});
  assert.equal(multi.imagesUsed,2);
  assert.equal(multi.design.furniture[0].position.x,3);
  const ignored = await generateLocalDesign({...req,images:[invalid]});
  assert.equal(ignored.imagesUsed,0);
  assert.equal(ignored.design.roomColors,undefined);
  const edit = await generateLocalDesign({...req,images:[right],currentFurniture:[a.design.furniture[0]],
    designMode:'enhance',preferences:{...req.preferences,brief:'add a lamp'}});
  assert.equal(edit.design.furniture[0].color,'#224488');
  assert.equal(edit.design.furniture[1].category,'lighting');
  assert.equal(edit.design.roomColors,undefined);
});

test('repeated full designs change positions and catalog choices under the same constraints', async () => {
  for (const type of ['Bedroom','Home Office']) {
    const req = makeBaseRequest(type, [{type:'door',wall:'south',width:.9,offsetFromCorner:.6}]);
    const positions = new Set<string>(), items = new Set<string>();
    for (let variation = 0; variation < 4; variation++) {
      const result = await generateLocalDesign({...req,variation});
      positions.add(JSON.stringify(result.design.furniture[0].position));
      items.add(result.design.furniture.map(f=>f.catalogItemId).sort().join(','));
      assert.ok('alternatives' in result && result.alternatives.length);
      for (const design of [result.design,...result.alternatives]) {
        assert.deepEqual(validateGeometry(design.furniture,req.room).issues,[]);
        assert.ok(design.furniture.length <= 8);
        assert.ok(design.furniture.reduce((sum,f)=>sum+(f.price??0),0) <= req.preferences.budget!);
      }
    }
    assert.equal(positions.size,4);
    assert.ok(items.size >= 3,type);
  }
});

test('Fallback Engine: Multi-Room Type Generation', async (t) => {
  const standardDoor: OpeningDef = {
    type: 'door',
    wall: 'south',
    offsetFromCorner: 0.5,
    width: 0.9,
  };
  const standardWindow: OpeningDef = {
    type: 'window',
    wall: 'north',
    offsetFromCorner: 1.5,
    width: 1.5,
  };
  const openings = [standardDoor, standardWindow];

  await t.test('Bedroom layout passes geometry validation with zero issues', () => {
    const req = makeBaseRequest('Bedroom', openings);
    const result = generateFallbackDesign(req);

    assert.ok(result.design.furniture.length >= 3, 'Should place multiple bedroom pieces');
    assert.strictEqual(result.design.furniture.some((f) => f.category === 'bed'), true, 'Should include a bed');

    // Run geometry validation on the generated layout
    const report = validateGeometry(
      result.design.furniture.map((f) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        category: f.category,
        position: f.position,
        rotationY: f.rotationY,
        dimensions: f.dimensions,
      })),
      { width: req.room.width, length: req.room.length, openings: req.room.openings },
    );

    assert.deepStrictEqual(report.issues, [], 'Bedroom fallback layout should have zero geometry issues');
  });

  await t.test('Home Office layout passes geometry validation with zero issues', () => {
    const req = makeBaseRequest('Home Office', openings);
    const result = generateFallbackDesign(req);

    assert.ok(result.design.furniture.length >= 2, 'Should place multiple office pieces');
    assert.strictEqual(result.design.furniture.some((f) => f.catalogItemId.includes('desk')), true, 'Should include a desk');

    const report = validateGeometry(
      result.design.furniture.map((f) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        category: f.category,
        position: f.position,
        rotationY: f.rotationY,
        dimensions: f.dimensions,
      })),
      { width: req.room.width, length: req.room.length, openings: req.room.openings },
    );

    assert.deepStrictEqual(report.issues, [], 'Home office fallback layout should have zero geometry issues');
  });

  await t.test('Living Room layout passes geometry validation with zero issues', () => {
    const req = makeBaseRequest('Living Room', openings);
    const result = generateFallbackDesign(req);

    assert.ok(result.design.furniture.length >= 2, 'Should place multiple living room pieces');

    const report = validateGeometry(
      result.design.furniture.map((f) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        category: f.category,
        position: f.position,
        rotationY: f.rotationY,
        dimensions: f.dimensions,
      })),
      { width: req.room.width, length: req.room.length, openings: req.room.openings },
    );

    assert.deepStrictEqual(report.issues, [], 'Living room fallback layout should have zero geometry issues');
  });

  await t.test('Dining Room layout passes geometry validation with zero issues', () => {
    const req = makeBaseRequest('Dining Room', openings);
    const result = generateFallbackDesign(req);

    assert.ok(result.design.furniture.length >= 2, 'Should place multiple dining room pieces');

    const report = validateGeometry(
      result.design.furniture.map((f) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        category: f.category,
        position: f.position,
        rotationY: f.rotationY,
        dimensions: f.dimensions,
      })),
      { width: req.room.width, length: req.room.length, openings: req.room.openings },
    );

    assert.deepStrictEqual(report.issues, [], 'Dining room fallback layout should have zero geometry issues');
  });
});

test('Fallback Engine: Constraints & Palettes', async (t) => {
  await t.test('strictly respects maxFurnitureItems', () => {
    const req = makeBaseRequest('Bedroom');
    req.preferences.maxFurnitureItems = 3;

    const result = generateFallbackDesign(req);
    assert.ok(result.design.furniture.length <= 3, `Expected <= 3 items, got ${result.design.furniture.length}`);
  });

  await t.test('generates Scandinavian palette for Scandinavian style', () => {
    const req = makeBaseRequest('Bedroom');
    req.preferences.style = 'Scandinavian';

    const result = generateFallbackDesign(req);
    assert.strictEqual(result.design.palette.some((p) => p.name.includes('Nordic') || p.name.includes('Sage')), true);
  });
});

test('enhancing preserves the bed and adds only the requested lamp', () => {
  const req = makeBaseRequest('Bedroom');
  const template = req.catalogue.find(item => item.category === 'bed')!;
  const bed = {
    id: 'existing-bed', catalogItemId: template.id, name: template.name, category: template.category,
    dimensions: template.dimensions, position: { x: 2.5, z: 1.3 }, rotationY: 0, color: '#123456', price: template.price,
  };
  req.currentFurniture = [bed];
  req.preferences.brief = 'Keep my bed in place and add a lamp.';
  for (const mode of ['auto', 'enhance'] as const) {
    const result = generateFallbackDesign({ ...req, designMode: mode });
    assert.equal(result.design.furniture.length, 2);
    assert.deepEqual(result.design.furniture[0], { ...bed, modelPath: template.modelPath, isResizable: template.isResizable });
    assert.equal(result.design.furniture[1].category, 'lighting');
  }
});

test('fallback skips unaffordable items and reports zero images used', () => {
  const req = makeBaseRequest('Home Office');
  req.preferences.budget = 1;
  req.images = [{ purpose: 'style-reference', mimeType: 'image/png', data: 'YWJj' }];
  const result = generateFallbackDesign(req);
  assert.equal(result.design.furniture.length, 0);
  assert.equal(result.imagesUsed, 0);
});

test('local edits place the requested quantity in empty rooms and report a budget shortfall', () => {
  const req = makeBaseRequest('Bedroom');
  req.designMode = 'enhance';
  req.preferences.brief = 'Add a cupborad and two chairs';
  const result = generateFallbackDesign(req).design;
  assert.deepEqual(result.furniture.map(f => f.catalogItemId), ['wardrobe-3door-01','armchair-01','armchair-01']);
  req.preferences.budget = 1;
  const limited = generateFallbackDesign(req).design;
  assert.equal(limited.furniture.length, 0);
  assert.match(limited.designNotes.join(' '), /remaining budget/);
});

test('cupboard resolves to a pantry cabinet in a kitchen', () => {
  const req = makeBaseRequest('Kitchen');
  req.designMode = 'enhance';
  req.preferences.brief = 'add cupboard';
  req.catalogue = [...req.catalogue, { ...req.catalogue[0], id: 'kitchen-pantry-01', name: 'Tall Pantry Cabinet' }];
  assert.equal(generateFallbackDesign(req).design.furniture[0].catalogItemId, 'kitchen-pantry-01');
});

test('local edits recognize short names for the new living room furniture', () => {
  const req = makeBaseRequest('Living Room');
  req.designMode = 'enhance';
  req.preferences.brief = 'Add a spindle chair, a paper lantern and a magnolia vase.';
  assert.deepEqual(generateFallbackDesign(req).design.furniture.map(f => f.catalogItemId),
    ['spindle-lounge-chair', 'paper-lantern-floor-lamp', 'magnolia-floor-vase']);
});
