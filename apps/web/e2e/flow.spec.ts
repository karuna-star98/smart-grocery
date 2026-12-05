import { expect, test } from '@playwright/test';

// Needs the full stack running (docker compose up) and the seed loaded (demo@grocery.app / demo1234).
test('login, add to list, check off, and see pantry', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Fill demo credentials' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
  await expect(page.getByText('Use soon').first()).toBeVisible();

  await page.goto('/list');
  const name = `E2E Mango ${Date.now()}`;
  await page.getByLabel('Item', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(name)).toBeVisible();
  await page.getByLabel(`Mark ${name} bought`).check();
  await expect(page.getByText(/In the basket/)).toBeVisible();

  await page.goto('/pantry');
  await expect(page.getByText('Amul Milk').first()).toBeVisible();
});

test('works offline after first load (queued toggle)', async ({ page, context }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Fill demo credentials' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.goto('/list');
  await expect(page.getByRole('heading', { name: 'Shopping list' })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('checkbox').first().check();
  await expect(page.getByText(/offline/i).first()).toBeVisible();
  await context.setOffline(false);
});
