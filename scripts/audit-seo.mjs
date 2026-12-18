// Audits the built site: titles, descriptions, H1s, canonicals, robots,
// JSON-LD, word count, duplicates, and sitemap coverage.
// Run after `npm run build` with: node scripts/audit-seo.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = 'dist';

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
  const text = visibleText(html);
  const canonical = first(html, /<link rel="canonical" href="([^"]+)"/);

  return {
    path,
    title: decodeEntities(first(html, /<title>([\s\S]*?)<\/title>/)),
    description: decodeEntities(first(html, /<meta name="description" content="([^"]*)"/)),
    h1: decodeEntities(
      [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)]
        .map((match) => match[1].replace(/<[^>]+>/g, ' ').trim())
        .join(' | '),
    ),
    h1Count: (html.match(/<h1[\s>]/g) || []).length,
    canonical,
    robots: first(html, /<meta name="robots" content="([^"]*)"/),
    jsonLd: (html.match(/application\/ld\+json/g) || []).length,
    words: text.split(/\s+/).filter(Boolean).length,
    spacing: findSpacingIssues(html),
  };
});

const sitemapFile = join(dist, 'sitemap-0.xml');
const sitemap = sitemapFile ? readFileSync(sitemapFile, 'utf8') : '';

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
    pad(page.jsonLd, 3),
    page.robots || 'MISSING',
  );

  const sameTitle = titles.get(page.title) ?? [];
  const sameDescription = descriptions.get(page.description) ?? [];
  const noindex = page.robots.includes('noindex');

  if (!page.title) failures.push(`${page.path}: missing title`);
  if (!page.description) failures.push(`${page.path}: missing description`);
  if (page.h1Count !== 1) failures.push(`${page.path}: expected one H1, found ${page.h1Count}`);
  if (!page.canonical) failures.push(`${page.path}: missing canonical`);
  if (sameTitle.length > 1)
    failures.push(`${page.path}: duplicate title (${sameTitle.join(', ')})`);
  if (sameDescription.length > 1)
    failures.push(`${page.path}: duplicate description (${sameDescription.join(', ')})`);
  for (const issue of page.spacing) {
    failures.push(`${page.path}: missing space near "${issue}"`);
  }

  if (page.canonical) {
    const canonicalPath = new URL(page.canonical).pathname;
    if (canonicalPath !== page.path && !(page.path === '/404.html' && canonicalPath === '/404/')) {
      failures.push(`${page.path}: canonical points at ${canonicalPath}`);
    }
  }

  if (page.title.length > 65) warnings.push(`${page.path}: title is ${page.title.length} chars`);
  if (page.description.length > 165)
    warnings.push(`${page.path}: description is ${page.description.length} chars`);
  if (page.jsonLd === 0) warnings.push(`${page.path}: no JSON-LD`);
  if (page.words < 250 && !noindex) warnings.push(`${page.path}: only ${page.words} words`);

  if (!noindex && sitemap && !sitemap.includes(`<loc>${page.canonical}</loc>`)) {
    warnings.push(`${page.path}: not in the sitemap`);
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
