import { expect, test } from '@playwright/test';

test('create an account, cancel sign-out, then sign out and sign back in', async ({ page }) => {
  await page.goto('/');
  const start = page.getByRole('button', { name: 'Start Designing →', exact: true });
  const dialog = page.getByRole('dialog');
  const signOut = page.getByRole('button', { name: 'Sign out', exact: true });
  await start.click();
  await dialog.getByRole('button', { name: 'Sign up' }).click();
  await dialog.getByLabel('Username').fill('visitor');
  await dialog.getByLabel('Password', { exact: true }).fill('room-demo');
  await dialog.getByLabel('Confirm password', { exact: true }).fill('mismatch');
  await dialog.getByRole('button', { name: 'Create Account' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Passwords do not match');
  await dialog.getByLabel('Confirm password', { exact: true }).fill('room-demo');
  await dialog.getByRole('button', { name: 'Create Account' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await signOut.click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await signOut.click();
  await dialog.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/');
  await start.click();
  await dialog.getByLabel('Username').fill('visitor');
  await dialog.getByLabel('Password', { exact: true }).fill('room-demo');
  await dialog.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/projects$/);
});
