// Smoke-tests a deployed build in a real browser: hydrate, load the sample,
// and download a GIF. Usage: node scripts/smoke-live.mjs [url]
import { chromium } from '@playwright/test';

const url = process.argv[2] ?? 'https://spritesheet-to-animation.pages.dev/';
const browser = await chromium.launch();

try {
  const page = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.locator('[data-hydrated="true"]').waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Try a sample sheet' }).click();
  await page.getByRole('heading', { name: 'Export', level: 2 }).waitFor();
  await page.getByText('8 frames', { exact: false }).waitFor();

  // The deployed build must let a number field be cleared and retyped.
  const columns = page.getByLabel('Columns', { exact: true });
  await columns.fill('');
  if ((await columns.inputValue()) !== '') {
    throw new Error('Number field did not clear');
  }
  await columns.fill('4');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download GIF/ }).click();
  const download = await downloadPromise;
  const path = await download.path();

  if (download.suggestedFilename() !== 'animation.gif' || !path) {
    throw new Error(`Unexpected download: ${download.suggestedFilename()}`);
  }
  if (errors.length > 0) {
    throw new Error(`Page errors: ${errors.join('; ')}`);
  }

  console.log(`Live smoke test passed: ${download.suggestedFilename()} from ${url}`);
} finally {
  await browser.close();
}
