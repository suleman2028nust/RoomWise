import { expect, test } from '@playwright/test';
import { FURNITURE_CATALOG } from '../src/data/furnitureCatalog';
import { collection } from '../src/data/collection';

test.use({launchOptions:{args:['--disable-gpu','--disable-webgl','--disable-software-rasterizer','--renderer-process-limit=2']}});

test.beforeEach(async ({page}) => {
  await page.route('https://*.fontshare.com/**', route => route.abort());
});

test('theme fades on request and skips animation with reduced motion', async ({page}) => {
  await page.emulateMedia({colorScheme:'light', reducedMotion:'no-preference'});
  await page.goto('/');
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = options => {
      const animation = start(options);
      void animation.ready.then(() => {
        document.body.dataset.fade = getComputedStyle(document.documentElement,
          '::view-transition-new(root)').animationDuration;
      });
      return animation;
    };
  });
  await page.getByRole('button',{name:'Switch to dark mode'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-fade','0.28s');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(() => delete document.body.dataset.fade);
  await page.getByRole('button',{name:'Switch to light mode'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await expect(page.locator('body')).not.toHaveAttribute('data-fade');
});

test('theme follows the device until overridden and persists through Studio', async ({page},info) => {
  await page.emulateMedia({colorScheme:'dark'});
  await page.addInitScript(() => localStorage.setItem('roomwise_session_v1',JSON.stringify('user-test')));
  await page.goto('/');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme','dark');
  await page.getByRole('button',{name:'Switch to light mode'}).click();
  await expect(root).toHaveAttribute('data-theme','light');
  await page.goto('/projects');
  await expect(page.getByRole('button',{name:'Sign out'})).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color','rgb(244, 241, 234)');
  await page.getByRole('button',{name:'Switch to dark mode'}).click();
  await expect(root).toHaveAttribute('data-theme','dark');
  await page.emulateMedia({colorScheme:'light'});
  for (const path of ['/settings','/library','/help','/history','/studio']) {
    await page.goto(path);
    await expect(page.locator('body')).toHaveCSS('background-color','rgb(25, 25, 23)');
  }
  const studio = page.getByRole('dialog',{name:/RoomWise Studio/});
  await studio.getByRole('button',{name:'2D Floorplan'}).click();
  await studio.getByRole('button',{name:'Catalog',exact:true}).click();
  await expect(studio.getByRole('article').first()).toHaveCSS('background-color','rgb(50, 50, 46)');
  await studio.screenshot({path:info.outputPath('dark.png')});
  await studio.getByRole('button',{name:'Switch to light mode'}).click();
  await expect(studio.getByRole('article').first()).toHaveCSS('background-color','rgb(255, 255, 255)');
  await page.reload();
  await expect(root).toHaveAttribute('data-theme','light');
});

test('every catalog card has a matching preview and price, and both placement controls work', async ({page,request},info) => {
  await page.addInitScript(() => localStorage.setItem('roomwise_session_v1',JSON.stringify('user-test')));
  await page.setViewportSize({width:1536,height:686});
  page.setDefaultTimeout(20000);
  await page.goto('/studio');
  const studio = page.getByRole('dialog',{name:/RoomWise Studio/});
  const button = (name:string) => studio.getByRole('button',{name,exact:true});
  await button('2D Floorplan').click();
  await studio.getByLabel('Budget currency').selectOption('PKR');
  await button('Catalog').click();
  const cards = studio.getByRole('article');
  await expect(cards).toHaveCount(FURNITURE_CATALOG.length);
  await expect(cards.first().getByRole('img')).toHaveJSProperty('naturalWidth',480);
  await studio.screenshot({path:info.outputPath('catalog.png')});
  const snapshots = await cards.evaluateAll(nodes => nodes.map(node=>({
    name:node.getAttribute('aria-label'),src:node.querySelector('img')?.getAttribute('src'),text:node.textContent,
  })));
  for(const item of FURNITURE_CATALOG) {
    const card = snapshots.find(s=>s.name===item.name);
    expect(card?.src).toBe('/catalog/'+item.id+'.webp');
    expect(card?.text).toContain('PKR '+item.price!.toLocaleString('en-US'));
    const response = await request.get(card!.src!);
    expect(response.ok()).toBeTruthy();
    expect(response.headers()['content-type']).toContain('image/webp');
  }
  await button('new').click();
  await expect(cards).toHaveCount(collection.length);
  await cards.filter({hasText:'Twin Bunk Bed'}).getByRole('button',{name:'Place in Room'}).click();
  await expect(studio.getByLabel('Select furniture').locator('option:checked')).toContainText('Twin Bunk Bed');
  await button('sofas').click();
  await expect(cards).toHaveCount(FURNITURE_CATALOG.filter(c=>c.id.startsWith('sofa-')).length);
  await button('Preview L-Shape Sectional Sofa').click();
  const detail = page.getByRole('dialog',{name:'L-Shape Sectional Sofa'});
  await expect(detail.getByText('PKR 165,000')).toBeVisible();
  await expect(detail.getByText('2.6 m')).toBeVisible();
  await detail.getByRole('button',{name:'Place in Room'}).click();
  const selection = studio.getByLabel('Select furniture');
  await expect(selection.locator('option:checked')).toContainText('L-Shape Sectional Sofa');
  await button('beds').click();
  await expect(cards).toHaveCount(FURNITURE_CATALOG.filter(c=>c.category==='bed').length);
  await page.setViewportSize({width:390,height:844});
  const sidebar = studio.getByRole('complementary');
  expect(await sidebar.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await sidebar.screenshot({path:info.outputPath('mobile.png')});
  await button('Preview King Bed').click();
  const king = page.getByRole('dialog',{name:'King Bed'});
  await expect(king.getByRole('img')).toBeVisible();
  await king.screenshot({path:info.outputPath('bed.png')});
  await page.keyboard.press('Escape');
  await expect(king).not.toBeVisible();
  await studio.getByRole('article',{name:'King Bed'}).getByRole('button',{name:'Place in Room'}).click();
  await expect(selection.locator('option:checked')).toContainText('King Bed');
  await button('all').click();
  await studio.getByLabel('Search furniture').fill('ceramic vase');
  await expect(cards).toHaveCount(1);
  await expect(cards.getByRole('img',{name:'Glazed Ceramic Vase'})).toBeVisible();
});
