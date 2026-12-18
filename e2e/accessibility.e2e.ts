import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = [
  '/',
  '/spritesheet-to-gif/',
  '/spritesheet-to-aseprite/',
  '/spritesheet-splitter/',
  '/formats/',
  '/guides/how-to-split-a-spritesheet/',
];

for (const path of pages) {
  test(`accessibility: ${path}`, async ({ page }) => {
    await page.goto(path);
    // Tool pages hydrate an island; wait so axe sees the settled markup.
    await page
      .locator('[data-hydrated]')
      .waitFor({ timeout: 5000 })
      .catch(() => {});

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const summary = results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(' ')),
    }));

    expect(summary).toEqual([]);
  });
}
