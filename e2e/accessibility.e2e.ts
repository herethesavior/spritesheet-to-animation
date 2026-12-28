import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(tags).analyze();
  const summary = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => node.target.join(' ')),
  }));
  expect(summary).toEqual([]);
}

const pages = [
  '/',
  '/formats/spritesheet-to-gif/',
  '/formats/spritesheet-to-aseprite/',
  '/formats/spritesheet-splitter/',
  '/formats/',
  '/guides/how-to-split-a-spritesheet/',
  '/guides/spritesheet-frame-size/',
  '/guides/sprite-sheet-rows-columns/',
  '/guides/sprite-sheet-margin-spacing/',
];

for (const path of pages) {
  test(`accessibility: ${path}`, async ({ page }) => {
    await page.goto(path);
    // Tool pages hydrate an island; wait so axe sees the settled markup.
    await page
      .locator('[data-hydrated]')
      .waitFor({ timeout: 5000 })
      .catch(() => {});

    await expectNoViolations(page);
  });
}

test('accessibility: dark mode calculator', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/guides/spritesheet-frame-size/');
  await page.locator('.calculator').scrollIntoViewIfNeeded();
  await page.locator('[data-ready="true"]').waitFor();
  await expectNoViolations(page);
});

test('accessibility: dark mode workspace', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.locator('[data-hydrated="true"]').waitFor();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'Try the slime' }).click();
  await expect(page.getByRole('heading', { name: 'Export', level: 2 })).toBeVisible();

  await expectNoViolations(page);
});
