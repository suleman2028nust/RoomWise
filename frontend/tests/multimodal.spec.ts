import { expect, test } from '@playwright/test';
import type { RoomProject } from '../src/types/roomwise';
import { BoxGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { pickOpeningTarget } from '../src/lib/roomGeometry';

test.use({
  launchOptions: { args: ['--disable-gpu', '--disable-webgl', '--disable-software-rasterizer', '--renderer-process-limit=2'] },
});

test('3D placement hits the visible wall and ignores cutaway walls', () => {
  const room = {width:5, length:6, height:3};
  const south = new Mesh(new BoxGeometry(5,3,.09));
  south.position.set(2.5,1.5,0);
  south.updateMatrixWorld();
  const north = south.clone();
  north.position.z = 6;
  north.visible = false;
  north.updateMatrixWorld();
  const walls = new Map([['north' as const,[north]],['south' as const,[south]]]);
  const ray = new Raycaster(new Vector3(3.4,3,8),new Vector3(0,-.2,-1).normalize());
  expect(pickOpeningTarget(ray,walls,room)).toEqual({wall:'south',along:3.4});
  ray.set(new Vector3(4.9,3,3),new Vector3(0,-1,0));
  expect(pickOpeningTarget(ray,walls,room)).toMatchObject({wall:'east',along:3});
  ray.set(new Vector3(-2,3,3),new Vector3(0,-1,0));
  expect(pickOpeningTarget(ray,walls,room)).toBeUndefined();
});

test('switch saved interiors, toggle openings and edit a clicked cupboard with speech', async ({page},info) => {
  // Exercise the browser fallback separately from local microphone recognition.
  await page.route('**/api/speech',route=>route.fulfill({json:{available:false}}));
  await page.setViewportSize({width:1536,height:686});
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
  await expect(studio.getByRole('button',{name:'Sketch room'})).toHaveCount(0);
  const switcher = studio.getByTitle('Switch or create interiors');
  await switcher.click();
  await studio.getByRole('button',{name:'Save Current as New Interior'}).click({trial:true});
  await studio.screenshot({path:info.outputPath('saved-interiors.png')});
  await studio.getByRole('button',{name:/Japandi Creative Studio/}).click();
  await expect(studio.getByLabel('Select furniture')).toContainText('Desk Chair');
  await switcher.click();
  await studio.getByRole('button',{name:/Master Suite Sanctuary/}).click();
  const scene = studio.getByLabel('Interactive 3D room');
  await expect(scene).toBeAttached();
  const original = await scene.elementHandle();
  for (const action of ['+ Door','+ Window']) {
    await click(action);
    await expect(studio.getByText(/Click near any wall/)).toBeVisible();
    expect(await original!.evaluate(element => element.isConnected)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(studio.getByText(/Click near any wall/)).toHaveCount(0);
  }
  await click('2D Floorplan');
  const bedroom=(await saved()).find(project=>project.id==='project-master-suite')!;
  const area=studio.getByRole('region',{name:/Interactive Room Viewport/});
  const bounds=(await area.boundingBox())!;
  await click('+ Window');
  await area.click({position:{x:bounds.width/2,y:bounds.height*.225}});
  await expect(studio.getByText(/Click near any wall/)).toHaveCount(0);
  await click('Voice');
  await studio.getByLabel('Select furniture').selectOption('');
  await studio.locator('g[aria-label="3-Door Wardrobe"] polygon').first().click();
  await say('Make this dark brown and rotate it 90 degrees.');
  await expect(studio.getByText(/Rotated 3-Door Wardrobe 90° and painted it dark brown/)).toBeVisible();
  await click('Save');
  await page.reload();
  await expect(studio.getByLabel('Select furniture')).toContainText('3-Door Wardrobe');
  const projects=await saved();
  const edited=projects.find(project=>project.id===bedroom.id)!;
  const wardrobe=edited.furniture.find(item=>item.catalogItemId==='wardrobe-3door-01')!;
  expect(wardrobe.rotationY).toBeCloseTo(0);
  expect(wardrobe.color).toBe('#503327');
  expect(edited.openings).toHaveLength(bedroom.openings.length+1);
  expect(edited.openings.at(-1)).toMatchObject({type:'window',wall:'south'});
});
