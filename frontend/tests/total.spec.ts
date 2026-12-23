import { expect, test } from '@playwright/test';

test.use({ launchOptions: { args: ['--disable-gpu', '--disable-webgl'] } });

test('manual room total tracks additions, removal and budget across Studio tabs', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('roomwise_session_v1', JSON.stringify('user-test'));
  });
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Create New Room', exact: true }).click();
  await page.getByLabel('Furniture budget', { exact: true }).fill('4000');
  await page.getByLabel('Budget currency').selectOption('PKR');
  await page.getByRole('button', { name: 'Create & Launch Studio' }).click();
  const studio = page.getByRole('dialog', { name: /RoomWise Studio/ });
  const total = studio.getByLabel('Room furniture cost');
  await expect(total).toContainText('PKR 0');
  await studio.getByRole('button', { name: 'Catalog', exact: true }).click();
  await studio.getByPlaceholder(/Search sofa/).fill('Ceramic Vase');
  const add = studio.getByRole('button', { name: 'Place in Room', exact: true });
  await add.click();
  await expect(total).toContainText('PKR 2,600');
  await expect(total).toContainText('PKR 1,400 left');
  await add.click();
  await expect(total).toContainText('PKR 5,200');
  await expect(total).toContainText('PKR 1,200 over budget');
  await studio.getByTitle('Delete item').click();
  await studio.getByRole('button', { name: 'Room Specs' }).click();
  await expect(total).toBeInViewport();
  await expect(total).toContainText('PKR 2,600');
});
