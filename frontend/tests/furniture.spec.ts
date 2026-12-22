import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { FURNITURE_CATALOG } from '../src/data/furnitureCatalog';
import type { RoomProject } from '../src/types/roomwise';
import { Box3, OrthographicCamera, Texture, Vector3 } from 'three';
import { detailedFurniture } from '../src/components/studio/furnitureModels';

const arrangement: [string, number, number, number][] = [
  ['rug-living-01', 2.2, 1.83, Math.PI/2],
  ['sofa-3seat-01', 2.12, .63, 0],
  ['spindle-lounge-chair', .74, 2.25, -1.2],
  ['round-coffee-table-01', 2.17, 1.84, 0],
  ['paper-lantern-floor-lamp', .53, .62, 0],
  ['plant-fiddle-01', 3.83, .45, 0],
  ['magnolia-floor-vase', 3.71, 1.36, 0],
];
const sample: RoomProject = {
  id: 'roomwise-walnut-reading-room', name: 'Walnut Reading Room',
  createdAt: '2026-12-12T00:00:00Z', updatedAt: '2026-12-12T00:00:00Z',
  room: {width:4.4,length:3.6,height:2.55,wallColor:'#e3daca',floorColor:'#c2a585'},
  preferences: {roomType:'Living Room', style:'Japandi', brief:'A quiet reading room with walnut seating and paper lighting.'},
  openings: [{id:'window', type:'window', wall:'south', width:1.65, height:1.08, offsetFromCorner:1.15}],
  activePalette: [],
  furniture: arrangement.map(([id,x,z,rotationY])=>{
    const item=FURNITURE_CATALOG.find(entry=>entry.id===id)!;
    return {id:'sample-'+id,catalogItemId:id,name:item.name,category:item.category,dimensions:item.dimensions,
      color:item.defaultColor,price:item.price,isResizable:!!item.isResizable,position:{x,z},rotationY};
  }),
};

test('detailed meshes fit their saved catalogue dimensions', () => {
  const models = ['spindle-lounge-chair','paper-lantern-floor-lamp','magnolia-floor-vase','sofa-3seat-01',
    'wardrobe-3door-01','kitchen-pantry-01','sideboard-01','credenza-mcm-01','dresser-01','nightstand-01',
    'dining-table-01','dining-table-small-01','dining-chair-01','bench-end-01',
    'sofa-lshape-01','armchair-01','round-coffee-table-01','plant-monstera-01','plant-fiddle-01','floor-lamp-01','table-lamp-01'];
  for (const id of models) {
    const template = FURNITURE_CATALOG.find(entry => entry.id === id)!;
    const group = detailedFurniture(template,template.defaultColor!,new Texture(),new Texture())!;
    const bounds = new Box3().setFromObject(group), size = bounds.getSize(new Vector3());
    expect(bounds.min.y,id).toBeCloseTo(0);
    expect(size.x,id).toBeCloseTo(template.dimensions.width);
    expect(size.y,id).toBeCloseTo(template.dimensions.height);
    expect(size.z,id).toBeCloseTo(template.dimensions.depth);
    expect(group.children.length,id).toBeLessThan(12);
  }
});

test('import a furnished living room, render its models, drag the spindle chair and undo', async ({page},info)=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',message=>{
    if(message.type()==='error' && /THREE|WebGL|shader/i.test(message.text())) errors.push(message.text());
  });
  const bundle=JSON.stringify({app:'RoomWise',version:'2.0.0',projects:[sample]},null,2);
  await writeFile(info.outputPath('walnut-reading-room.json'),bundle);
  await page.addInitScript(()=>localStorage.setItem('roomwise_session_v1',JSON.stringify('user-test')));
  await page.goto('/settings');
  await page.getByRole('button',{name:'Storage & Backup'}).click();
  await page.locator('input[type=file]').setInputFiles({name:'walnut-reading-room.json',mimeType:'application/json',buffer:Buffer.from(bundle)});
  await expect(page.getByText(/Backup restored successfully/)).toBeVisible();
  await page.goto('/projects/'+sample.id);
  await page.getByRole('button',{name:'Open in Studio'}).click();
  const studio=page.getByRole('dialog',{name:/RoomWise Studio/});
  await studio.getByRole('button',{name:'3D Isometric',exact:true}).click();
  const canvas=studio.locator('canvas');
  await expect(canvas).toBeVisible();
  const originalCanvas = await canvas.elementHandle();
  await studio.getByTitle('Zoom in', {exact:true}).click();
  await expect(studio.getByText('110%', {exact:true})).toBeVisible();
  await studio.getByTitle('Zoom out', {exact:true}).click();
  await expect(studio.getByText('100%', {exact:true})).toBeVisible();
  expect(await originalCanvas!.evaluate(el => el.isConnected)).toBe(true);
  const rect=(await canvas.boundingBox())!;
  const cameraSize=sample.room.width*.68*Math.max(1,rect.height/rect.width);
  const aspect=rect.width/rect.height;
  const camera=new OrthographicCamera(-cameraSize*aspect,cameraSize*aspect,cameraSize,-cameraSize,.01,130);
  const center=new Vector3(sample.room.width/2,.55,sample.room.length/2);
  camera.position.copy(center).add(new Vector3(7,7,9));camera.lookAt(center);camera.updateMatrixWorld();
  const chair=sample.furniture.find(f=>f.catalogItemId==='spindle-lounge-chair')!;
  const point=new Vector3(chair.position.x,.42,chair.position.z).project(camera);
  const x=rect.x+(point.x+1)*rect.width/2, y=rect.y+(1-point.y)*rect.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+35,y+18,{steps:5});await page.mouse.up();
  await expect(studio.getByRole('button',{name:'Undo move'})).toBeVisible();
  await studio.getByRole('button',{name:'Undo move'}).click();
  expect(await originalCanvas!.evaluate(el => el.isConnected)).toBe(true);
  await studio.getByRole('button',{name:'2D Floorplan',exact:true}).click();
  const footprint=studio.locator('g[aria-label="Walnut Spindle Lounge Chair"]');
  await expect(footprint).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'Open in Studio'}).click();
  await studio.getByRole('button',{name:'3D Isometric',exact:true}).click();
  await expect(canvas).toBeVisible();
  await canvas.screenshot({path:info.outputPath('living-room.png')});
  expect(errors).toEqual([]);
});
