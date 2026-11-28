import test from 'node:test';
import assert from 'node:assert/strict';
import { satOverlap, validateGeometry, type FurniturePlacement, type OpeningDef } from '../src/geometry.js';

test('Geometry: SAT collision detection', async (t) => {
  await t.test('detects overlap between two axis-aligned overlapping boxes', () => {
    const a = { cx: 2.0, cz: 2.0, hw: 1.0, hd: 1.0, angle: 0 };
    const b = { cx: 2.5, cz: 2.5, hw: 1.0, hd: 1.0, angle: 0 };
    assert.strictEqual(satOverlap(a, b), true);
  });

  await t.test('detects no overlap between two separated boxes', () => {
    const a = { cx: 1.0, cz: 1.0, hw: 0.5, hd: 0.5, angle: 0 };
    const b = { cx: 4.0, cz: 4.0, hw: 0.5, hd: 0.5, angle: 0 };
    assert.strictEqual(satOverlap(a, b), false);
  });

  await t.test('handles 45-degree rotated boxes accurately', () => {
    const a = { cx: 2.0, cz: 2.0, hw: 0.5, hd: 0.5, angle: Math.PI / 4 };
    const b = { cx: 2.0, cz: 2.0, hw: 0.5, hd: 0.5, angle: 0 };
    assert.strictEqual(satOverlap(a, b), true);
  });
});

test('Geometry: Room Boundary Validation', async (t) => {
  await t.test('passes when all furniture is within room boundaries', () => {
    const placements: FurniturePlacement[] = [
      {
        id: 'item-1',
        catalogItemId: 'bed-queen-01',
        name: 'Queen Bed',
        category: 'bed',
        position: { x: 2.5, z: 2.5 },
        rotationY: 0,
        dimensions: { width: 1.6, depth: 2.0, height: 0.55 },
      },
    ];

    const report = validateGeometry(placements, { width: 5.0, length: 5.0, openings: [] });
    assert.strictEqual(report.issues.length, 0);
  });

  await t.test('detects out-of-bounds furniture footprint', () => {
    const placements: FurniturePlacement[] = [
      {
        id: 'item-oob',
        catalogItemId: 'bed-queen-01',
        name: 'Queen Bed',
        category: 'bed',
        position: { x: 0.2, z: 2.5 }, // width is 1.6, half is 0.8, x - 0.8 = -0.6 (out of bounds)
        rotationY: 0,
        dimensions: { width: 1.6, depth: 2.0, height: 0.55 },
      },
    ];

    const report = validateGeometry(placements, { width: 5.0, length: 5.0, openings: [] });
    assert.strictEqual(report.issues.some((i) => i.type === 'out-of-bounds'), true);
  });
});

test('Geometry: Door Clearance (0.9m Buffer)', async (t) => {
  const southDoor: OpeningDef = {
    type: 'door',
    wall: 'south',
    offsetFromCorner: 1.0,
    width: 0.9,
  };

  await t.test('flags furniture placed within 0.9m door clearance corridor', () => {
    const placements: FurniturePlacement[] = [
      {
        id: 'obstructing-chair',
        catalogItemId: 'armchair-01',
        name: 'Accent Armchair',
        category: 'seating',
        position: { x: 1.45, z: 0.4 }, // squarely in door entrance zone
        rotationY: 0,
        dimensions: { width: 0.75, depth: 0.8, height: 0.85 },
      },
    ];

    const report = validateGeometry(placements, { width: 5.0, length: 5.0, openings: [southDoor] });
    assert.strictEqual(report.issues.some((i) => i.type === 'door-blocked'), true);
  });

  await t.test('passes when furniture is outside the 0.9m door clearance zone', () => {
    const placements: FurniturePlacement[] = [
      {
        id: 'clear-chair',
        catalogItemId: 'armchair-01',
        name: 'Accent Armchair',
        category: 'seating',
        position: { x: 1.45, z: 1.8 }, // well clear of door
        rotationY: 0,
        dimensions: { width: 0.75, depth: 0.8, height: 0.85 },
      },
    ];

    const report = validateGeometry(placements, { width: 5.0, length: 5.0, openings: [southDoor] });
    assert.strictEqual(report.issues.filter((i) => i.type === 'door-blocked').length, 0);
  });
});

test('Geometry: Window Obstruction (> 1.5m)', async (t) => {
  const northWindow: OpeningDef = {
    type: 'window',
    wall: 'north',
    offsetFromCorner: 2.0,
    width: 1.5,
  };

  await t.test('flags tall wardrobe blocking window', () => {
    const placements: FurniturePlacement[] = [
      {
        id: 'tall-wardrobe',
        catalogItemId: 'wardrobe-3door-01',
        name: '3-Door Wardrobe',
        category: 'storage',
        position: { x: 2.75, z: 4.65 }, // tall item right at north window
        rotationY: 0,
        dimensions: { width: 1.8, depth: 0.6, height: 2.1 }, // height 2.1m > 1.5m
      },
    ];

    const report = validateGeometry(placements, { width: 5.0, length: 5.0, openings: [northWindow] });
    assert.strictEqual(report.issues.some((i) => i.type === 'window-blocked'), true);
  });

  await t.test('allows low desk or bed under window', () => {
    const placements: FurniturePlacement[] = [
      {
        id: 'low-desk',
        catalogItemId: 'desk-study-01',
        name: 'Writing Desk',
        category: 'table',
        position: { x: 2.75, z: 4.65 },
        rotationY: 0,
        dimensions: { width: 1.4, depth: 0.6, height: 0.75 }, // height 0.75m < 1.5m
      },
    ];

    const report = validateGeometry(placements, { width: 5.0, length: 5.0, openings: [northWindow] });
    assert.strictEqual(report.issues.filter((i) => i.type === 'window-blocked').length, 0);
  });
});

test('Geometry: Rug Floor Covering Exclusion', async (t) => {
  await t.test('does not report collision between rug and furniture sitting on it', () => {
    const placements: FurniturePlacement[] = [
      {
        id: 'floor-rug',
        catalogItemId: 'rug-rect-01',
        name: 'Woven Floor Rug',
        category: 'decor',
        position: { x: 2.5, z: 2.5 },
        rotationY: 0,
        dimensions: { width: 2.0, depth: 3.0, height: 0.02 },
      },
      {
        id: 'bed-on-rug',
        catalogItemId: 'bed-queen-01',
        name: 'Queen Bed',
        category: 'bed',
        position: { x: 2.5, z: 2.5 }, // directly on top of rug
        rotationY: 0,
        dimensions: { width: 1.6, depth: 2.0, height: 0.55 },
      },
    ];

    const report = validateGeometry(placements, { width: 5.0, length: 5.0, openings: [] });
    assert.strictEqual(report.issues.filter((i) => i.type === 'overlap').length, 0);
  });
});
