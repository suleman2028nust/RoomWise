import { expect, test } from '@playwright/test';
import type { RoomProject } from '../src/types/roomwise';

test.use({
  launchOptions: { args: ['--disable-gpu', '--disable-webgl', '--disable-software-rasterizer', '--renderer-process-limit=2'] },
});

test('draw a bedroom, place a window and edit a clicked cupboard with speech', async ({page},info) => {
  await page.addInitScript(() => {
    localStorage.setItem('roomwise_session_v1', JSON.stringify('user-test'));
    class Recognition {
      onstart?: () => void;
      onresult?: (event: unknown) => void;
      send = (event: Event) => {
        const transcript = (event as CustomEvent).detail;
        this.onresult?.({resultIndex:0,results:[{isFinal:true,0:{transcript}}]});
      };
      start() { window.addEventListener('test-speech',this.send); this.onstart?.(); }
      stop() { window.removeEventListener('test-speech',this.send); }
      abort() { this.stop(); }
    }
    Object.assign(window,{ SpeechRecognition: Recognition });
  });
  const say = (phrase:string) => page.evaluate(text=>{
    window.dispatchEvent(new CustomEvent('test-speech',{detail:text}));
  },phrase);
  const saved = () => page.evaluate(():RoomProject[] =>
    JSON.parse(localStorage.getItem('roomwise_projects_v2_user-test') ?? '[]'));
  await page.goto('/studio');
  const studio=page.getByRole('dialog',{name:/RoomWise Studio/});
  const click=(name:string) => studio.getByRole('button',{name,exact:true}).click();
  await click('Sketch room');
  const area=studio.getByLabel('Room drawing area');
  const bounds=(await area.boundingBox())!;
  const draw=async (points:number[][])=>{
    await page.mouse.move(points[0][0],points[0][1]);
    await page.mouse.down();
    for (const [left,top] of points.slice(1)) await page.mouse.move(left,top,{steps:6});
    await page.mouse.up();
  };
  const left=bounds.x+bounds.width*.25, right=left+bounds.width*.50;
  const top=bounds.y+bounds.height*.2, bottom=top+bounds.height*.60;
  await draw([[left,top],[right,top+4],[right-3,bottom],[left,bottom+3],[left+2,top]]);
  await click('Voice');
  await say('This is my bedroom, 12 by 14 feet.');
  await expect(studio.getByText(/Bedroom · 3.66 × 4.27 m/)).toBeVisible();
  const outline=(await area.locator('rect[aria-label="Room outline"]').boundingBox())!;
  const wallLine=[[outline.x+outline.width*.68,outline.y],[outline.x+outline.width*.27,outline.y]];
  await draw(wallLine);
  await say('Add a window here.');
  await expect(studio.getByText(/1 opening/)).toBeVisible();
  await draw(wallLine);
  await studio.getByLabel('Sketch command').fill('Add a door here');
  await click('Apply command');
  await expect(studio.getByRole('alert')).toContainText('overlaps');
  await click('Undo');
  await studio.screenshot({path:info.outputPath('sketch.png')});
  await click('Create in 3D');
  await expect(studio.getByLabel('Sketch a new room')).toHaveCount(0);
  await expect(studio.getByText('Bedroom sketch', {exact:true}).first()).toBeVisible();
  const bedroom=(await saved())[0];
  expect(bedroom.preferences.roomType).toBe('Bedroom');
  expect(bedroom.room.width).toBeCloseTo(3.6576,4);
  expect(bedroom.room.length).toBeCloseTo(4.2672,4);
  expect(bedroom.openings).toHaveLength(1);
  expect(bedroom.openings[0]).toMatchObject({wall:'south',type:'window'});
  expect(bedroom.openings[0].offsetFromCorner).toBeCloseTo(.99,1);
  expect(bedroom.openings[0].width).toBeCloseTo(1.5,1);
  await click('Catalog');
  await studio.getByPlaceholder(/Search sofa/).fill('cupboard');
  await click('Place in Room');
  await click('2D Floorplan');
  await studio.getByLabel('Select furniture').selectOption('');
  await studio.locator('g[aria-label="3-Door Wardrobe"] polygon').first().click();
  await say('Make this dark brown and rotate it 90 degrees.');
  await expect(studio.getByText(/Rotated 3-Door Wardrobe 90° and painted it dark brown/)).toBeVisible();
  await click('Save');
  await page.reload();
  await expect(studio.getByLabel('Select furniture')).toContainText('3-Door Wardrobe');
  const projects=await saved();
  const edited=projects.find(project=>project.id===bedroom.id)!;
  expect(edited.furniture[0].rotationY).toBeCloseTo(Math.PI/2);
  expect(edited.furniture[0].color).toBe('#503327');
  expect(edited.openings).toEqual(bedroom.openings);
  expect(projects.some(project=>project.id==='project-master-suite')).toBeTruthy();
});
