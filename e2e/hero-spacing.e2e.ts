import { expect, test } from '@playwright/test';

const cases: [string, number, number][] = [
  ['mobile', 390, 844],
  ['mobile-small', 360, 740],
  ['tablet', 768, 1024],
  ['tablet-landscape', 1024, 768],
  ['laptop', 1366, 768],
  ['laptop-chrome', 1366, 657],
  ['laptop-small', 1280, 720],
  ['laptop-tall', 1440, 900],
  ['laptop-chrome-tall', 1440, 780],
  ['desktop', 1920, 1080],
  ['desktop-chrome', 1920, 969],
  ['big', 2560, 1440],
];

/** The shared height-aware scale from global.css. */
function expectedGap(height: number): number {
  return Math.min(32, Math.max(18, height * 0.025));
}

test('hero spacing follows one height-aware scale on every screen', async ({ page }) => {
  for (const [name, width, height] of cases) {
    await page.setViewportSize({ width, height });
    await page.goto('/');

    const metrics = await page.evaluate(() => {
      const hero = document.querySelector('.hero');
      const zone = document.querySelector('.dropzone');
      if (!hero || !zone) return null;
      return {
        paddingTop: Number.parseFloat(getComputedStyle(hero).paddingTop),
        zoneBottom: Math.round(zone.getBoundingClientRect().bottom),
        viewport: window.innerHeight,
      };
    });
    if (!metrics) throw new Error(`Missing hero metrics at ${name}`);

    expect(metrics.paddingTop, `${name} hero gap`).toBeGreaterThanOrEqual(18);
    expect(metrics.paddingTop, `${name} hero gap`).toBeLessThanOrEqual(32);
    expect(
      Math.abs(metrics.paddingTop - expectedGap(height)),
      `${name} hero gap follows the shared scale (${metrics.paddingTop}px)`,
    ).toBeLessThanOrEqual(0.1);
    // Keeping the whole dropzone in view is a desktop/laptop requirement;
    // phones scroll naturally.
    if (width >= 900) {
      expect(metrics.zoneBottom, `${name} dropzone fits`).toBeLessThanOrEqual(metrics.viewport);
    }
  }
});
