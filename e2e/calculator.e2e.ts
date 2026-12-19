import { expect, type Page, test } from '@playwright/test';

const guide = '/guides/spritesheet-frame-size/';

async function openCalculator(page: Page): Promise<void> {
  await page.goto(guide);
  // The island hydrates when it becomes visible; scroll to it and wait for its ready marker.
  await page.locator('.calculator').scrollIntoViewIfNeeded();
  await page.locator('[data-ready="true"]').waitFor();
}

test('calculator updates as you type and flags fractional frames', async ({ page }) => {
  await openCalculator(page);

  const width = page.getByLabel('Sheet width');
  await width.fill('510');

  await expect(page.getByText('63.75 × 64 px')).toBeVisible();
  await expect(page.getByText(/does not divide into whole-pixel frames/)).toBeVisible();
  await expect(page.getByText(/6 px left over horizontally/)).toBeVisible();
});

test('calculator validates bad inputs without crashing', async ({ page }) => {
  await openCalculator(page);

  await page.getByLabel('Columns').fill('0');
  await expect(page.getByText('Columns must be at least 1.')).toBeVisible();
  await expect(page.getByText('Fix the highlighted fields to see the frame size.')).toBeVisible();
  await expect(page.getByLabel('Columns')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('Columns').fill('8');
  await page.getByLabel('Left margin').fill('600');
  await expect(
    page.getByText('Left and right margins leave no room inside the sheet.'),
  ).toBeVisible();
});

test('calculator resets and copies the result', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openCalculator(page);

  await page.getByLabel('Sheet width').fill('128');
  await page.getByLabel('Sheet height').fill('64');
  await page.getByLabel('Columns').fill('4');
  await page.getByLabel('Rows').fill('2');
  await expect(page.getByText('32 × 32 px')).toBeVisible();

  await page.getByRole('button', { name: 'Copy results' }).click();
  await expect(page.getByText('Results copied to the clipboard.')).toBeVisible();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain('Frame size: 32 x 32 px');
  expect(clipboard).toContain('Total frames: 8');

  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByLabel('Sheet width')).toHaveValue('512');
  await expect(page.getByText('64 × 64 px')).toBeVisible();
});

test('calculator fits a 320px screen without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await openCalculator(page);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.getByText('64 × 64 px')).toBeVisible();
});
