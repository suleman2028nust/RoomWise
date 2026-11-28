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
