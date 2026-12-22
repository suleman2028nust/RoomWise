import { expect, test } from '@playwright/test';
import { useRoomStore } from '../src/store/roomStore';
import { hasOverlap } from '../src/lib/placement';

const current = useRoomStore.getState;
test.beforeEach(() => {
  useRoomStore.setState({...useRoomStore.getInitialState(), furniture: [], openings: []});
});

test('solid pieces avoid the bed on insertion, move and repair', () => {
  for (const id of ['bed-queen-01', 'bookshelf-tall-01', 'paper-lantern-floor-lamp', 'round-pouf', 'rug-rect-01']) {
    current().addFurnitureFromCatalog(id);
    expect(current().placementMessage).toBeNull();
  }
  const original = current().furniture;
  const [bed, shelf, lamp, pouf, rug] = original;
  expect(rug.position).toEqual(bed.position);
  expect(hasOverlap(original)).toBe(false);
  current().updateFurniture(shelf.id, {position: bed.position});
  expect(current().placementMessage).toContain(bed.name);
  expect(current().furniture).toBe(original);
  const stacked = [bed, shelf, lamp, pouf, rug].map(f => ({...f, position: bed.position}));
  useRoomStore.setState({furniture: stacked});
  current().separateItems();
  expect(hasOverlap(current().furniture)).toBe(false);
  expect(current().furniture.map(f => f.id)).toEqual(original.map(f => f.id));
});

test('tabletop decor follows the table and can be moved to clear floor space', () => {
  current().addFurnitureFromCatalog('nightstand-01');
  current().addFurnitureFromCatalog('ceramic-vase');
  const [table, vase] = current().furniture;
  expect(vase.supportId).toBe(table.id);
  current().updateFurniture(table.id, {position: {x: 1, z: 1}});
  expect(current().furniture[1].position).toEqual({x: 1, z: 1});
  current().updateFurniture(vase.id, {supportId: undefined, elevation: 0, position: {x: 1, z: 1}});
  expect(current().furniture[1].supportId).toBeUndefined();
  expect(hasOverlap(current().furniture)).toBe(false);
});

test('a full room rejects another piece without changing the project', () => {
  current().addFurnitureFromCatalog('bed-queen-01');
  const bed = current().furniture[0];
  useRoomStore.setState({
    room: {...current().room, width: bed.dimensions.width, length: bed.dimensions.depth},
    furniture: [{...bed, position: {x: bed.dimensions.width / 2, z: bed.dimensions.depth / 2}}],
  });
  const before = current().furniture;
  current().addFurnitureFromCatalog('round-pouf');
  expect(current().placementMessage).toContain('No clear spot');
  expect(current().furniture).toBe(before);
});
