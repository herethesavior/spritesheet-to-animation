// Crawls the deployed site in a real browser and checks every page.
// Usage: node scripts/audit-live.mjs [baseUrl]  (run after `npm run build`)
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'https://spritesheet-to-animation.pages.dev';
const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

const problems = [];
const browser = await chromium.launch();

try {
  const page = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  for (const url of urls) {
    errors.length = 0;
    const response = await page.goto(url, { waitUntil: 'networkidle' });
    const status = response?.status() ?? 0;
    if (status !== 200) problems.push(`${url}: HTTP ${status}`);

    if (!(await page.title())) problems.push(`${url}: missing title`);
    const h1 = await page.locator('h1').count();
    if (h1 !== 1) problems.push(`${url}: ${h1} H1 elements`);
    if (errors.length > 0) problems.push(`${url}: ${errors.join('; ')}`);
  }

  // Unknown URLs must serve the custom 404 with a 404 status.
  const notFound = await page.goto(new URL('/definitely-not-a-page', base).href);
  if (notFound?.status() !== 404) problems.push(`404 route: HTTP ${notFound?.status()}`);

  // The retargeted Aseprite guide keeps its old URL working.
  const redirect = await fetch(new URL('/guides/formats/spritesheet-to-aseprite/', base), {
    redirect: 'manual',
  });
  if (redirect.status !== 301) problems.push(`old Aseprite guide: HTTP ${redirect.status}`);
  const location = redirect.headers.get('location') ?? '';
  if (!location.includes('/guides/aseprite-animation-tags/')) {
    problems.push(`old Aseprite guide redirects to ${location || 'nowhere'}`);
  }

  // Supporting files for indexing and verification, with their content types.
  const expectedTypes = {
    '/robots.txt': 'text/plain',
    '/sitemap.xml': 'xml',
    '/sitemap-index.xml': 'xml',
    '/llms.txt': 'text/plain',
    '/site.webmanifest': 'json',
    '/google215ab8f5d7e62e8a.html': 'text/html',
  };
  for (const [path, expectedType] of Object.entries(expectedTypes)) {
    const response = await fetch(new URL(path, base));
    if (!response.ok) {
      problems.push(`${path}: HTTP ${response.status}`);
      continue;
    }
    const type = response.headers.get('content-type') ?? '';
    if (!type.includes(expectedType)) problems.push(`${path}: content type ${type || 'missing'}`);
  }

  // /sitemap.xml is the entry point consoles use; it must parse, and any index
  // children must exist.
  const sitemapResponse = await fetch(new URL('/sitemap.xml', base));
  const sitemapText = sitemapResponse.ok ? await sitemapResponse.text() : '';
  if (!sitemapText.startsWith('<?xml')) {
    problems.push('/sitemap.xml: not XML');
  } else if (sitemapText.includes('<sitemapindex')) {
    for (const match of sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const child = await fetch(match[1]);
      if (!child.ok) problems.push(`sitemap child ${match[1]}: HTTP ${child.status}`);
    }
  } else if (!sitemapText.includes('<urlset')) {
    problems.push('/sitemap.xml: neither a sitemap index nor a URL set');
  }

  // Well-formedness is checked by an actual XML parser in the browser.
  const xmlError = await page.evaluate((text) => {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    return doc.querySelector('parsererror')?.textContent ?? '';
  }, sitemapText);
  if (xmlError) problems.push(`/sitemap.xml: XML parse error ${xmlError}`);

  // robots.txt must advertise a sitemap that actually exists.
  const robots = await (await fetch(new URL('/robots.txt', base))).text();
  for (const match of robots.matchAll(/^Sitemap:\s*(\S+)$/gim)) {
    const response = await fetch(match[1]);
    if (!response.ok) problems.push(`robots.txt sitemap ${match[1]}: HTTP ${response.status}`);
  }

  // Mobile layout must not scroll sideways, on page types with different content.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [
      '/',
      '/formats/spritesheet-to-gif/',
      '/formats/spritesheet-splitter/',
      '/formats/',
      '/guides/spritesheet-frame-size/',
    ]) {
      await page.goto(new URL(path, base).href);
      await page
        .locator('[data-hydrated]')
        .waitFor({ timeout: 5000 })
        .catch(() => {});
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (overflow > 1) problems.push(`${path}: ${overflow}px horizontal overflow at ${width}px`);
    }
  }

  // The theme toggle must work in production.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(base);
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  if ((await page.locator('html').getAttribute('data-theme')) !== 'dark') {
    problems.push('dark mode toggle did not apply');
  }
} finally {
  await browser.close();
}

if (problems.length > 0) {
  console.error('Live audit problems:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  `Live audit passed: ${urls.length} pages, 404, redirect, assets, mobile layout, dark mode.`,
);
