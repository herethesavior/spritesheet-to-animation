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
  await page.getByLabel('Personalized advertising').uncheck();
  await page.getByRole('button', { name: 'Save my choices' }).click();

  await expect
    .poll(() => page.evaluate(() => (window as ConsentWindow).SprAdConsent?.choice))
    .toMatchObject({ personalized: false, measurement: true });
  await expect(page.locator('[data-consent-banner]')).toBeHidden();

  await context.close();
});

test('non-European time zone gets the compact notice', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'America/New_York' });
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(page.locator('[data-consent-standard]')).toBeVisible();
  await expect(page.locator('[data-consent-strict]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Manage choices' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Decline ads' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as ConsentWindow).SprAdConsent?.personalizedAdsAllowed()),
    )
    .toBe(false);

  await context.close();
});
