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

test('opening a saved bedroom separates a rotated wardrobe from the bed and keeps it clear', () => {
  const initial = useRoomStore.getInitialState();
  const [bed, left, right, wardrobe] = initial.furniture;
  const merged = [bed, left, right, {...wardrobe, position: {...bed.position}}];
  const project = {...initial.projects[0], furniture: merged};
  expect(hasOverlap(merged)).toBe(true);
  useRoomStore.setState({hasInitialized: true, projects: [project]});
  expect(current().loadProject(project.id)).toBe(true);
  const repaired = current().furniture;
  expect(hasOverlap(repaired)).toBe(false);
  expect(repaired.slice(0, 3)).toEqual(merged.slice(0, 3));
  expect(repaired[3].id).toBe(wardrobe.id);
  expect(Math.abs(repaired[3].position.x - bed.position.x) >= 1.1 ||
    Math.abs(repaired[3].position.z - bed.position.z) >= 1.9).toBe(true);
  for (const rotationY of [0, Math.PI / 2, Math.PI / 4]) {
    current().updateFurniture(wardrobe.id, {position: bed.position, rotationY});
    expect(current().placementMessage).toContain(bed.name);
    expect(current().furniture).toBe(repaired);
  }
  current().saveCurrentProject();
  current().loadProject(project.id);
  expect(current().furniture).toEqual(repaired);
});

test('a full bedroom keeps every item and warns if repair is impossible', () => {
  const initial = useRoomStore.getInitialState();
  const [bed,,,wardrobe] = initial.furniture;
  const furniture = [bed, wardrobe].map(item => ({...item, position: {x: 0.8, z: 1}}));
  const project = {...initial.projects[0], room: {...initial.room, width: 1.6, length: 2}, openings: [], furniture};
  useRoomStore.setState({hasInitialized: true, projects: [project]});
  current().loadProject(project.id);
  expect(current().placementMessage).toContain('No clear space');
  expect(current().furniture).toEqual(furniture);
});

test('Studio repairs a stored bedroom, rejects a 3D drag into the bed and saves it clear', async ({page}) => {
  const {OrthographicCamera, Vector3} = await import('three');
  const initial = useRoomStore.getInitialState();
  const [bed, left, right, wardrobe] = initial.furniture;
  const project = {...initial.projects[0], furniture: [bed,left,right,{...wardrobe,position:bed.position}]};
  await page.addInitScript(p => {
    localStorage.setItem('roomwise_session_v1', JSON.stringify('user-test'));
    if (!localStorage.getItem('roomwise_projects_v2_user-test')) {
      localStorage.setItem('roomwise_projects_v2_user-test', JSON.stringify([p]));
    }
  }, project);
  await page.goto('/studio');
  const studio = page.getByRole('dialog',{name:/RoomWise Studio/});
  const canvas = studio.locator('canvas');
  await expect(canvas).toBeVisible();
  const save = async () => {
    await studio.getByTitle('Save Project').click();
    return page.evaluate(() => JSON.parse(localStorage.getItem('roomwise_projects_v2_user-test')!)[0].furniture) as Promise<typeof project.furniture>;
  };
  const repaired = await save();
  expect(hasOverlap(repaired)).toBe(false);
  const rect = (await canvas.boundingBox())!;
  const {width, length} = project.room;
  const size = Math.max(width,length)*.68*Math.max(1,rect.height/rect.width);
  const half = size*rect.width/rect.height;
  const camera = new OrthographicCamera(-half,half,size,-size,.01,130);
  const center = new Vector3(width/2,.55,length/2);
  camera.position.copy(center).add(new Vector3(7,7,9));
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const point = (item: typeof bed) => {
    const v = new Vector3(item.position.x,1,item.position.z).project(camera);
    return [rect.x+(v.x+1)*rect.width/2,rect.y+(1-v.y)*rect.height/2] as const;
  };
  await page.mouse.move(...point(repaired[3]));
  await page.mouse.down();
  await page.mouse.move(...point(bed));
  await page.mouse.up();
  await expect(studio.getByText(/Wardrobe would overlap Queen Bed/)).toBeVisible();
  expect(await save()).toEqual(repaired);
  await page.reload();
  await expect(canvas).toBeVisible();
  expect(await save()).toEqual(repaired);
});
