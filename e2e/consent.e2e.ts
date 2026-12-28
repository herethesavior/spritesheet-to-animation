import { expect, test } from '@playwright/test';

test('consent banner is temporarily disabled in restricted regions', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'Europe/London' });
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(page.locator('[data-consent-banner]')).toBeHidden();
  await expect(page.locator('[data-consent-settings]')).toBeHidden();
  await context.close();
});

test('consent banner is temporarily disabled in standard regions', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(page.locator('[data-consent-banner]')).toBeHidden();
  await expect(page.locator('[data-consent-settings]')).toBeHidden();
  await context.close();
});

test('ad script does not load while ads are temporarily disabled', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  const page = await context.newPage();
  await page.route('**pagead2.googlesyndication.com**', (route) => route.abort());
  await page.goto('/');
  await page.waitForTimeout(500);

  await expect(page.locator('script[src*="pagead2.googlesyndication.com"]')).toHaveCount(0);
  await context.close();
});
