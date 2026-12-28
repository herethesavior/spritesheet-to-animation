import { expect, test } from '@playwright/test';

interface AdConsent {
  personalizedAdsAllowed(): boolean;
  choice: { personalized?: boolean; measurement?: boolean } | null;
}
type ConsentWindow = Window & { SprAdConsent?: AdConsent };

test('EEA time zone gets the strict consent notice, and rejecting persists', async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: 'Europe/London' });
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(page.locator('[data-consent-strict]')).toBeVisible();
  await expect(page.locator('[data-consent-standard]')).toBeHidden();

  // Personalized ads stay off in restricted regions even after accepting,
  // until a Google-certified CMP is integrated.
  await page.getByRole('button', { name: 'Accept all' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as ConsentWindow).SprAdConsent?.personalizedAdsAllowed()),
    )
    .toBe(false);
  await expect
    .poll(() => page.evaluate(() => (window as ConsentWindow).SprAdConsent?.choice?.personalized))
    .toBe(true);

  await page.reload();
  await expect(page.locator('[data-consent-banner]')).toBeHidden();

  // The footer reopens the notice, and Reject all turns both choices off.
  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await expect(page.locator('[data-consent-strict]')).toBeVisible();
  await page.getByRole('button', { name: 'Reject all' }).click();
  await expect
    .poll(() => page.evaluate(() => (window as ConsentWindow).SprAdConsent?.choice?.personalized))
    .toBe(false);
  await expect(page.locator('[data-consent-banner]')).toBeHidden();

  await context.close();
});

test('manage choices saves granular consent in restricted regions', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'Europe/Berlin' });
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await page.getByRole('button', { name: 'Manage choices' }).click();
  await page.getByLabel('Personalized ads').uncheck();
  await page.getByRole('button', { name: 'Save my choices' }).click();

  await expect
    .poll(() => page.evaluate(() => (window as ConsentWindow).SprAdConsent?.choice))
    .toMatchObject({ personalized: false, measurement: true });
  await expect(page.locator('[data-consent-banner]')).toBeHidden();

  await context.close();
});

test('ad script loads for standard regions even before a choice is made', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  const page = await context.newPage();
  await page.route('**pagead2.googlesyndication.com**', (route) => route.abort());
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect
    .poll(() => page.locator('script[src*="pagead2.googlesyndication.com"]').count())
    .toBe(1);
  // No choice yet means ads may show, but personalization is not allowed.
  await expect
    .poll(() =>
      page.evaluate(() => (window as ConsentWindow).SprAdConsent?.personalizedAdsAllowed()),
    )
    .toBe(false);

  await context.close();
});

test('standard-region decline keeps ads loading but turns personalization off', async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  await context.addInitScript(() =>
    localStorage.setItem(
      'ad-consent',
      JSON.stringify({ v: 1, region: 'standard', personalized: false, measurement: false }),
    ),
  );
  const page = await context.newPage();
  await page.route('**pagead2.googlesyndication.com**', (route) => route.abort());
  await page.goto('/');

  await expect
    .poll(() => page.locator('script[src*="pagead2.googlesyndication.com"]').count())
    .toBe(1);
  await expect
    .poll(() =>
      page.evaluate(() => (window as ConsentWindow).SprAdConsent?.personalizedAdsAllowed()),
    )
    .toBe(false);

  await context.close();
});

test('standard-region allow turns personalization on and keeps ads loading', async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  await context.addInitScript(() =>
    localStorage.setItem(
      'ad-consent',
      JSON.stringify({ v: 1, region: 'standard', personalized: true, measurement: true }),
    ),
  );
  const page = await context.newPage();
  await page.route('**pagead2.googlesyndication.com**', (route) => route.abort());
  await page.goto('/');

  await expect
    .poll(() => page.locator('script[src*="pagead2.googlesyndication.com"]').count())
    .toBe(1);
  await expect
    .poll(() =>
      page.evaluate(() => (window as ConsentWindow).SprAdConsent?.personalizedAdsAllowed()),
    )
    .toBe(true);

  await context.close();
});

test('restricted regions load no ad script even after accepting', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'Europe/London' });
  await context.addInitScript(() =>
    localStorage.setItem(
      'ad-consent',
      JSON.stringify({ v: 1, region: 'restricted', personalized: true, measurement: true }),
    ),
  );
  const page = await context.newPage();
  await page.route('**pagead2.googlesyndication.com**', (route) => route.abort());
  await page.goto('/');
  await page.waitForTimeout(500);

  await expect(page.locator('script[src*="pagead2.googlesyndication.com"]')).toHaveCount(0);

  await context.close();
});

test('non-European time zone gets the compact notice', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  const page = await context.newPage();
  await page.route('**pagead2.googlesyndication.com**', (route) => route.abort());
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(page.locator('[data-consent-standard]')).toBeVisible();
  await expect(page.locator('[data-consent-strict]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Manage choices' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Turn off personalized ads' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as ConsentWindow).SprAdConsent?.personalizedAdsAllowed()),
    )
    .toBe(false);
  // Ads still load in standard regions; only personalization is off.
  await expect
    .poll(() => page.locator('script[src*="pagead2.googlesyndication.com"]').count())
    .toBe(1);

  await context.close();
});

test('standard-region allow button enables personalization', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  const page = await context.newPage();
  await page.route('**pagead2.googlesyndication.com**', (route) => route.abort());
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await page.getByRole('button', { name: 'Allow personalized ads' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as ConsentWindow).SprAdConsent?.personalizedAdsAllowed()),
    )
    .toBe(true);
  await expect
    .poll(() => page.locator('script[src*="pagead2.googlesyndication.com"]').count())
    .toBe(1);
  await expect(page.locator('[data-consent-banner]')).toBeHidden();

  await context.close();
});
