// Verifies that every internal link in the built site resolves.
// Run after `npm run build` with: node scripts/check-links.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dist = resolve('dist');

function walk(directory) {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const pages = walk(dist).filter((file) => file.endsWith('.html'));
const problems = [];

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = match[1];
    if (!url.startsWith('/') || url.startsWith('//')) continue;

    const clean = url.split('#')[0].split('?')[0];
    if (clean === '') continue;

    const target = join(dist, clean.replace(/^\//, ''));
    const candidates = [target, join(target, 'index.html'), `${target}.html`];
    if (!candidates.some((candidate) => existsSync(candidate))) {
      problems.push(`${page.replace(dist, '')}: ${url}`);
    }
  }
}

if (problems.length > 0) {
  console.error('Broken internal links:');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log(`Checked ${pages.length} pages - all internal links resolve.`);
