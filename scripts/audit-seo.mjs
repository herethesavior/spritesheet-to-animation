// Audits the built site: titles, descriptions, H1s, canonicals, robots,
// Open Graph, JSON-LD (syntax, required fields, Article dates and images),
// image alt attributes, word count, duplicates, and sitemap coverage.
// Run after `npm run build` with: node scripts/audit-seo.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = 'dist';
const site = 'https://spritesheet-to-animation.pages.dev';

function walk(directory) {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function first(html, pattern) {
  const match = html.match(pattern);
  return match ? match[1].trim() : '';
}

function metaContent(html, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = html.match(new RegExp(`<meta (?:property|name)="${escaped}" content="([^"]*)"`));
  return match ? match[1].trim() : '';
}

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function visibleText(html) {
  const body = first(html, /<body[^>]*>([\s\S]*?)<\/body>/s) || html;
  return decodeEntities(
    body
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Astro collapses whitespace between text and inline elements when they sit on
 * different lines, which renders as "onGitHubunder". Flag those joins.
 */
function findSpacingIssues(html) {
  const patterns = [
    /([A-Za-z0-9.,;:!?])<(a|code|em|strong)[ >]/g,
    /<\/(a|code|em|strong)>([A-Za-z])/g,
  ];
  const issues = new Set();

  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      const snippet = html
        .slice(Math.max(0, match.index - 25), match.index + 45)
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      issues.add(snippet);
    }
  }

  return [...issues];
}

/** Path of a URL on the production origin, or null for another origin. */
function localPath(url) {
  try {
    const parsed = new URL(url);
    return parsed.origin === site ? parsed.pathname : null;
  } catch {
    return null;
  }
}

function assetExists(pathname) {
  const file = join(dist, pathname.replace(/^\//, ''));
  return [file, join(file, 'index.html')].some((candidate) => existsSync(candidate));
}

function pagePath(file) {
  const path = `/${relative(dist, file).split(sep).join('/')}`;
  if (path === '/index.html') return '/';
  if (path.endsWith('/index.html')) return path.slice(0, -'index.html'.length);
  return path;
}

const files = walk(dist).filter(
  (file) => file.endsWith('.html') && !/google[0-9a-f]+\.html$/i.test(file),
);
const pages = files.map((file) => {
  const html = readFileSync(file, 'utf8');
  const path = pagePath(file);
  const canonical = first(html, /<link rel="canonical" href="([^"]+)"/);
  const tocBlock = html.match(/<nav class="toc"[\s\S]*?<\/nav>/)?.[0] ?? '';

  return {
    path,
    tocLinks: [...tocBlock.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]),
    ids: new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])),
    related: [...html.matchAll(/<ul class="related">([\s\S]*?)<\/ul>/g)].map(
      (match) => (match[1].match(/<li>/g) ?? []).length,
    ),
    title: decodeEntities(first(html, /<title>([\s\S]*?)<\/title>/)),
    description: decodeEntities(metaContent(html, 'description')),
    h1: decodeEntities(
      [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)]
        .map((match) => match[1].replace(/<[^>]+>/g, ' ').trim())
        .join(' | '),
    ),
    h1Count: (html.match(/<h1[\s>]/g) || []).length,
    canonical,
    robots: metaContent(html, 'robots'),
    ogType: metaContent(html, 'og:type'),
    ogImage: metaContent(html, 'og:image'),
    viewport: metaContent(html, 'viewport'),
    jsonLd: [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
      (match) => match[1],
    ),
    images: [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]),
    words: visibleText(html).split(/\s+/).filter(Boolean).length,
    spacing: findSpacingIssues(html),
  };
});

const sitemapFile = join(dist, 'sitemap-0.xml');
const sitemap = existsSync(sitemapFile) ? readFileSync(sitemapFile, 'utf8') : '';
const sitemapUrls = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]));

const sitemapIndexFile = join(dist, 'sitemap-index.xml');
const sitemapIndex = existsSync(sitemapIndexFile) ? readFileSync(sitemapIndexFile, 'utf8') : '';
const sitemapChildren = [...sitemapIndex.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const sitemapXmlFile = join(dist, 'sitemap.xml');
const sitemapXml = existsSync(sitemapXmlFile) ? readFileSync(sitemapXmlFile, 'utf8') : '';

const failures = [];
const warnings = [];

const titles = new Map();
const descriptions = new Map();
for (const page of pages) {
  titles.set(page.title, [...(titles.get(page.title) ?? []), page.path]);
  descriptions.set(page.description, [...(descriptions.get(page.description) ?? []), page.path]);
}

const pad = (value, width) => String(value).padEnd(width);

console.log(
  pad('PAGE', 38),
  pad('TITLE', 6),
  pad('DESC', 6),
  pad('H1', 3),
  pad('WORDS', 6),
  pad('LD', 3),
  'ROBOTS',
);
console.log('-'.repeat(90));

for (const page of pages) {
  console.log(
    pad(page.path, 38),
    pad(page.title.length || 'MISSING', 6),
    pad(page.description.length || 'MISSING', 6),
    pad(page.h1Count, 3),
    pad(page.words, 6),
    pad(page.jsonLd.length, 3),
    page.robots || 'MISSING',
  );

  const sameTitle = titles.get(page.title) ?? [];
  const sameDescription = descriptions.get(page.description) ?? [];
  const noindex = page.robots.includes('noindex');

  if (!page.title) failures.push(`${page.path}: missing title`);
  if (!page.description) failures.push(`${page.path}: missing description`);
  if (page.h1Count !== 1) failures.push(`${page.path}: expected one H1, found ${page.h1Count}`);
  if (!page.canonical) failures.push(`${page.path}: missing canonical`);
  if (!page.robots) failures.push(`${page.path}: missing robots meta`);
  if (!page.ogType) failures.push(`${page.path}: missing og:type`);
  if (!page.viewport.includes('width=device-width'))
    failures.push(`${page.path}: viewport does not set width=device-width`);
  if (sameTitle.length > 1)
    failures.push(`${page.path}: duplicate title (${sameTitle.join(', ')})`);
  if (sameDescription.length > 1)
    failures.push(`${page.path}: duplicate description (${sameDescription.join(', ')})`);
  for (const issue of page.spacing) {
    failures.push(`${page.path}: missing space near "${issue}"`);
  }

  if (page.canonical) {
    const canonical = new URL(page.canonical);
    if (canonical.origin !== site) {
      failures.push(`${page.path}: canonical is on ${canonical.origin}, not ${site}`);
    }
    if (
      canonical.pathname !== page.path &&
      !(page.path === '/404.html' && canonical.pathname === '/404/')
    ) {
      failures.push(`${page.path}: canonical points at ${canonical.pathname}`);
    }
  }

  if (page.ogImage) {
    const imagePath = localPath(page.ogImage);
    if (!imagePath) failures.push(`${page.path}: og:image is not on ${site}`);
    else if (!assetExists(imagePath))
      failures.push(`${page.path}: og:image ${imagePath} does not exist`);
  } else {
    failures.push(`${page.path}: missing og:image`);
  }

  const schemaNodes = [];
  for (const [index, block] of page.jsonLd.entries()) {
    let parsed;
    try {
      parsed = JSON.parse(block);
    } catch (error) {
      failures.push(`${page.path}: JSON-LD block ${index + 1} is invalid JSON (${error.message})`);
      continue;
    }
    for (const node of Array.isArray(parsed) ? parsed : [parsed]) {
      if (!node['@context']) failures.push(`${page.path}: JSON-LD node without @context`);
      if (!node['@type']) failures.push(`${page.path}: JSON-LD node without @type`);
      schemaNodes.push(node);
    }
  }

  const articles = schemaNodes.filter((node) => node['@type'] === 'Article');
  for (const article of articles) {
    for (const property of [
      'headline',
      'description',
      'image',
      'mainEntityOfPage',
      'author',
      'publisher',
    ]) {
      if (!article[property]) failures.push(`${page.path}: Article is missing ${property}`);
    }
    for (const property of ['datePublished', 'dateModified']) {
      const value = article[property];
      if (value === undefined) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
        failures.push(
          `${page.path}: Article ${property} "${value}" is not an ISO 8601 date (YYYY-MM-DD)`,
        );
      }
    }
    if (
      article.datePublished &&
      article.dateModified &&
      Date.parse(article.dateModified) < Date.parse(article.datePublished)
    ) {
      failures.push(`${page.path}: Article dateModified is before datePublished`);
    }
    if (article.image) {
      const imagePath = localPath(article.image);
      if (!imagePath) failures.push(`${page.path}: Article image is not on ${site}`);
      else if (!assetExists(imagePath))
        failures.push(`${page.path}: Article image ${imagePath} does not exist`);
    }
  }
  if (articles.length > 0 && page.ogType !== 'article') {
    failures.push(`${page.path}: Article schema but og:type is "${page.ogType}"`);
  }

  for (const image of page.images) {
    if (!/\balt=/.test(image)) {
      failures.push(`${page.path}: <img> without alt (${image.slice(0, 90)})`);
    }
  }

  for (const count of page.related) {
    if (count === 0) failures.push(`${page.path}: Related section has no links`);
  }

  const isGuide = page.path.startsWith('/guides/') && page.path !== '/guides/';
  if (isGuide) {
    if (page.tocLinks.length < 4) {
      failures.push(`${page.path}: table of contents is missing or has fewer than 4 links`);
    }
    for (const link of page.tocLinks) {
      if (!page.ids.has(link)) {
        failures.push(`${page.path}: table of contents link #${link} has no target`);
      }
    }
  }

  const inSitemap = page.canonical ? sitemapUrls.has(page.canonical) : false;
  if (noindex && inSitemap) failures.push(`${page.path}: noindex page is listed in the sitemap`);
  if (!noindex && sitemap && !inSitemap)
    failures.push(`${page.path}: indexable page is missing from the sitemap`);

  if (page.title.length > 65) warnings.push(`${page.path}: title is ${page.title.length} chars`);
  if (page.description.length > 165)
    warnings.push(`${page.path}: description is ${page.description.length} chars`);
  // Structured data describes indexable pages; error and other noindex pages are exempt.
  if (page.jsonLd.length === 0 && !noindex) warnings.push(`${page.path}: no JSON-LD`);
  if (page.words < 250 && !noindex) warnings.push(`${page.path}: only ${page.words} words`);
}

const pagePaths = new Set(pages.map((page) => page.path));
for (const url of sitemapUrls) {
  const path = new URL(url).pathname;
  if (!pagePaths.has(path)) failures.push(`sitemap: ${url} has no built page`);
}
if (sitemapUrls.size === 0) failures.push('sitemap: no URLs found in dist/sitemap-0.xml');

// Both public entry points must exist: /sitemap.xml for consoles and the
// index that robots.txt used to reference.
if (!sitemap.startsWith('<?xml')) failures.push('sitemap: sitemap-0.xml is missing or not XML');
if (!sitemapIndex.startsWith('<?xml'))
  failures.push('sitemap: sitemap-index.xml is missing or not XML');
if (!sitemapXml.startsWith('<?xml'))
  failures.push('sitemap: /sitemap.xml is missing or not XML (run npm run build)');
for (const child of sitemapChildren) {
  const path = localPath(child);
  if (!path) failures.push(`sitemap index: ${child} is not on ${site}`);
  else if (!existsSync(join(dist, path.replace(/^\//, ''))))
    failures.push(`sitemap index: ${child} was not built`);
}
for (const url of sitemapUrls) {
  if (!url.startsWith(`${site}/`)) failures.push(`sitemap: ${url} is not on ${site}`);
}
if (sitemapXml.includes('<sitemapindex')) {
  for (const child of sitemapChildren) {
    if (!sitemapXml.includes(`<loc>${child}</loc>`))
      failures.push(`sitemap.xml: index is missing ${child}`);
  }
} else if (sitemapXml) {
  for (const url of sitemapUrls) {
    if (!sitemapXml.includes(`<loc>${url}</loc>`)) failures.push(`sitemap.xml: missing ${url}`);
  }
}

console.log('');
if (failures.length > 0) {
  console.log('FAILURES');
  for (const failure of failures) console.log(`  x ${failure}`);
}
if (warnings.length > 0) {
  console.log('WARNINGS');
  for (const warning of warnings) console.log(`  ! ${warning}`);
}
if (failures.length === 0 && warnings.length === 0) {
  console.log('All pages pass the audit.');
} else {
  console.log(`\n${pages.length} pages, ${failures.length} failures, ${warnings.length} warnings.`);
}

if (failures.length > 0) process.exit(1);
