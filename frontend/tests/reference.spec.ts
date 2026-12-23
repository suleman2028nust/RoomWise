import { expect, test } from '@playwright/test';
import type { GenerateDesignResponse, RoomProject } from '../src/types/roomwise';
import { FURNITURE_CATALOG } from '../src/data/furnitureCatalog';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

test.use({
  launchOptions: { args: ['--disable-gpu', '--disable-webgl', '--disable-software-rasterizer', '--renderer-process-limit=2'] },
});

// Optional real-photo regression suite. Public photo IDs and setup are in backend/README.md.
const photoFolder = process.env.ROOMWISE_PHOTO_DIR;
test('room photos drive distinct groups and relative positions at the same variation', async ({request}) => {
  test.skip(!photoFolder, 'Requires the Pexels test photos and local model');
  const sample = async (id:number, roomType = 'Living Room') => {
    const bytes = await readFile(join(photoFolder!,`roomwise-photo-${id}.jpg`));
    const res = await request.post('http://localhost:3001/api/design/generate', {data:{
      room:{width:5.5,length:6.5,height:3,openings:[
        {type:'door',wall:'south',width:.9,offsetFromCorner:.6},
        {type:'window',wall:'north',width:1.6,offsetFromCorner:1.65},
      ]},
      preferences:{roomType,style:'Warm Minimalist',brief:'A spacious room',maxFurnitureItems:8},
      catalogue:FURNITURE_CATALOG,localPlanner:true,variation:0,designMode:'replace',
      images:[{purpose:'room-photo',mimeType:'image/jpeg',data:bytes.toString('base64')}],
    }});
    expect(res.ok()).toBeTruthy();
    const data: GenerateDesignResponse = await res.json();
    expect(data.validation.issues).toEqual([]);
    expect(data.design.summary).toContain('Photo layout');
    const items = data.design.furniture;
    const anchor = items[0];
    const relative = items.map(f=>{
      const dx = f.position.x-anchor.position.x, dz = f.position.z-anchor.position.z;
      const s = Math.sin(anchor.rotationY), c = Math.cos(anchor.rotationY);
      return {...f, right:dx*c+dz*s, front:-dx*s+dz*c};
    });
    return (id:string) => relative.filter(f=>f.catalogItemId.startsWith(id));
  };
  const sectional = await sample(12933002);
  expect(sectional('sofa-lshape')).toHaveLength(1);
  expect(sectional('plant').map(p=>Math.sign(p.right)).sort()).toEqual([-1,1]);
  expect(sectional('round-coffee')[0].front).toBeGreaterThan(0);
  expect(sectional('tv')).toHaveLength(0);
  const chair = await sample(16052383);
  expect(chair('armchair')[0].front).toBeGreaterThan(0);
  expect(chair('tv')).toHaveLength(0);
  const bedroom = await sample(7061089,'Bedroom');
  const stands = bedroom('nightstand');
  expect(stands.map(f=>Math.sign(f.right)).sort()).toEqual([-1,1]);
  expect(bedroom('table-lamp').map(f=>f.supportId).sort()).toEqual(stands.map(f=>f.id).sort());
  expect(bedroom('floor-lamp')).toHaveLength(0);
  const minimal = await sample(29696169);
  expect(minimal('plant').some(f=>f.right>0)).toBeTruthy();
  expect(minimal('sofa-3seat')).toHaveLength(1);
  const media = await sample(7512042);
  expect(media('tv')[0].front).toBeGreaterThan(media('round-coffee')[0].front);
  const dining = await sample(6180676,'Dining Room');
  expect(dining('dining-chair')).toHaveLength(4);
  expect(dining('dining-chair').filter(f=>f.front>0)).toHaveLength(2);
  const office = await sample(8373803,'Office');
  expect(office('desk-study')).toHaveLength(1);
  expect(office('chair-desk')[0].right).toBeGreaterThan(0);
});

test('upload a bedroom photo and preview the matching bedside lamps', async ({page},info) => {
  test.skip(!photoFolder, 'Requires the Pexels test photos and local model');
  await page.addInitScript(() => localStorage.setItem('roomwise_session_v1', JSON.stringify('user-test')));
  await page.goto('/studio');
  const studio = page.getByRole('dialog',{name:/RoomWise Studio/});
  await studio.getByRole('button',{name:'2D Floorplan'}).click();
  await studio.getByRole('button',{name:'No limit'}).click();
  await studio.locator('input[type=file]').setInputFiles(join(photoFolder!,'roomwise-photo-7061089.jpg'));
  await expect(studio.getByAltText('Reference 1')).toBeVisible();
  await studio.getByRole('button',{name:'Generate AI Design'}).click();
  await expect(studio.getByText(/Photo layout with/)).toBeVisible({timeout:15000});
  await expect(studio.getByText(/Matched from the photo.*Ceramic Table Lamp.*Ceramic Table Lamp/)).toBeVisible();
  // The floor plan now uses furniture symbols instead of printed name labels.
  const lamps = studio.locator('g[aria-label="Ceramic Table Lamp"] .plan-symbol');
  const stands = studio.locator('g[aria-label="Bedside Nightstand"] .plan-symbol');
  await expect(lamps).toHaveCount(2);
  await expect(stands).toHaveCount(2);
  const centers = async (items: typeof lamps) => items.evaluateAll(nodes =>
    nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }).sort((a,b) => a.x - b.x || a.y - b.y));
  const tables = await centers(stands);
  for (const [i, lamp] of (await centers(lamps)).entries()) {
    await expect(lamps.nth(i)).toBeVisible();
    await expect(stands.nth(i)).toBeVisible();
    expect(Math.hypot(lamp.x - tables[i].x, lamp.y - tables[i].y)).toBeLessThan(2);
  }
  await studio.getByText('Compare with uploaded photos').click();
  await expect(studio.getByAltText('Uploaded room photo 1')).toBeVisible();
  await studio.screenshot({path:info.outputPath('bedroom-comparison.png')});
});

test('living room proposals vary the seating group and respect a screen-free brief', async ({request}) => {
  const generate = async (variation:number, brief:string) => {
    const result = await request.post('http://localhost:3001/api/design/generate', {data:{
      room:{width:5.5,length:6.5,height:3,openings:[{type:'door',wall:'south',width:.9,offsetFromCorner:.6}]},
      preferences:{roomType:'Living Room',style:'Warm Minimalist',brief,maxFurnitureItems:8},
      designMode:'replace',localPlanner:true,catalogue:FURNITURE_CATALOG,variation,
    }});
    expect(result.ok()).toBeTruthy();
    const data: GenerateDesignResponse = await result.json();
    expect(data.validation.issues).toEqual([]);
    return data.design.furniture.map(f=>f.catalogItemId);
  };
  const brief = 'A comfortable family lounge';
  expect(await generate(0,brief)).toContain('tv-console-01');
  const conversation = await generate(1,brief);
  expect(conversation).toContain('round-coffee-table-01');
  expect(conversation.filter(id=>id==='spindle-lounge-chair')).toHaveLength(2);
  const reading = await generate(2,brief);
  expect(reading).toContain('bookshelf-tall-01');
  expect(reading).toContain('chaise-lounge-01');
  expect(await generate(0,'A reading corner with no TV')).not.toContain('tv-console-01');
});

test('photos guide preview, regeneration, saved finishes and undo', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('roomwise_session_v1', JSON.stringify('user-test')));
  await page.goto('/studio');
  const studio = page.getByRole('dialog',{name:/RoomWise Studio/});
  const click = (name:string) => studio.getByRole('button',{name,exact:true}).click();
  const saved = () => page.evaluate(():RoomProject => {
    const projects: RoomProject[] = JSON.parse(localStorage.getItem('roomwise_projects_v2_user-test') ?? '[]');
    return projects.find(p=>p.id === 'project-master-suite')!;
  });
  const generate = async (button:string) => {
    const pending = page.waitForResponse(r=>r.url().endsWith('/api/design/generate'));
    await click(button);
    const response = await pending;
    expect(response.ok()).toBeTruthy();
    const data: GenerateDesignResponse = await response.json();
    expect(data.validation.issues).toEqual([]);
    return data;
  };
  await click('2D Floorplan');
  await click('No limit');
  const original = await saved();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d')!;
    for (const [top,color] of [[0,'#ddeeff'],[16,'#225599'],[38,'#bb8855']] as const) {
      ctx.fillStyle = color;
      ctx.fillRect(0,top,48,48-top);
    }
    return canvas.toDataURL().split(',')[1];
  });
  await studio.locator('input[type=file]').setInputFiles({
    name:'blue.png',mimeType:'image/png',buffer:Buffer.from(png,'base64'),
  });
  await expect(studio.getByAltText('Reference 1')).toBeVisible();
  const a = await generate('Generate AI Design');
  await expect(studio.getByText(/Reference photos used · 1 of 1/)).toBeVisible();
  expect(a.design.roomColors?.walls?.north).toBe('#ddeeff');
  expect(a.design.furniture[0].color).toBe('#225599');
  const b = await generate('Regenerate');
  expect(b.design.furniture[0].position).not.toEqual(a.design.furniture[0].position);
  expect(b.design.furniture.map(f=>f.catalogItemId).sort()).not.toEqual(a.design.furniture.map(f=>f.catalogItemId).sort());
  expect(b.alternatives?.length).toBeGreaterThan(0);
  await studio.getByLabel(/Layout alternative/).selectOption('1');
  await click('Apply Design to Room');
  const applied = await saved();
  expect(applied.room.floorColor).toBe('#bb8855');
  expect(applied.room.wallColors?.west).toBe('#ddeeff');
  expect(applied.furniture[0].position).toEqual(b.alternatives![0].furniture[0].position);
  await click('Undo');
  const restored = await saved();
  expect(restored.room).toEqual(original.room);
  expect(restored.activePalette).toEqual(original.activePalette);
  expect(restored.furniture).toEqual(original.furniture);
  await studio.getByTitle('Switch or create interiors').click();
  await studio.getByRole('button',{name:/Japandi Creative Studio/}).click();
  await expect(studio.getByText('Reference Photos (0/4)')).toBeVisible();
});
