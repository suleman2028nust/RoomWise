import { expect, test } from '@playwright/test';

test.use({ launchOptions: { args: ['--disable-gpu', '--disable-webgl'] } });

test('saved room names follow the preset unless the user supplies a name', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('roomwise_session_v1', JSON.stringify('user-test'));
  });
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Create New Room', exact: true }).click();
  const studio = page.getByRole('dialog', { name: /RoomWise Studio/ });
  for (const [type, name] of [['Bathroom', 'Bathroom'], ['Kitchen', 'Kitchen'],
    ['Kitchen', 'Kitchen 2'], ['Bathroom', 'Guest bath']]) {
    const first = name === 'Bathroom';
    if (!first) await studio.getByRole('button', { name: 'New Interior', exact: true }).click();
    const form = page.locator('form').filter({ hasText: first ? 'Create & Launch Studio' : 'Create & Open' });
    if (name === 'Guest bath') await form.locator('input[type=text]').first().fill(name);
    await form.getByRole('button', { name: type, exact: true }).click();
    await form.locator('button[type=submit]').click();
    await expect(studio.getByTitle('Click to rename project')).toHaveText(name);
    await studio.getByTitle('Save Project').click();
  }
  await studio.getByRole('button', { name: 'Close studio' }).click();
  await expect(studio).toBeHidden();
  await page.reload();
  for (const name of ['Bathroom', 'Kitchen', 'Kitchen 2', 'Guest bath']) {
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  }
});
