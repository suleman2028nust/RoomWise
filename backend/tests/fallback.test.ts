import test from 'node:test';
import assert from 'node:assert/strict';
import { generateFallbackDesign } from '../src/services/fallback.js';
import { validateGeometry, type OpeningDef } from '../src/geometry.js';
import { BACKEND_FURNITURE_CATALOG } from '../src/constants/catalog.js';
import type { GenerateDesignRequest } from '../src/schemas.js';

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
