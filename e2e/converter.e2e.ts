import { expect, test } from '@playwright/test';

test('loads a sample sheet and downloads a GIF', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.screenshot({ path: 'test-results/home.png', fullPage: true });

  await page.getByRole('button', { name: 'Try a sample sheet' }).click();
  await expect(page.getByRole('heading', { name: 'Export' })).toBeVisible();
  await expect(page.getByText('8 frames', { exact: false })).toBeVisible();
  await page.screenshot({ path: 'test-results/workspace.png', fullPage: true });

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download GIF/ }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('animation.gif');
  expect(await download.path()).toBeTruthy();
  expect(errors).toEqual([]);
});

test('exports a ZIP of PNG frames', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.getByRole('button', { name: 'Try a sample sheet' }).click();
  await page.getByLabel('Format').selectOption('png-frames');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download 8 PNGs/ }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('frames.zip');
  expect(await download.path()).toBeTruthy();
});
