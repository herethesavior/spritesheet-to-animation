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

function resolves(url) {
  const target = join(dist, url.replace(/^\//, ''));
  const candidates = [target, join(target, 'index.html'), `${target}.html`];
  return candidates.some((candidate) => existsSync(candidate));
}

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = match[1];
    if (!url.startsWith('/') || url.startsWith('//')) continue;

    const clean = url.split('#')[0].split('?')[0];
    if (clean === '') continue;

    if (!resolves(clean)) {
      problems.push(`${page.replace(dist, '')}: ${url}`);
    }
  }
}

// llms.txt is written for machines, so its links are not part of any page.
const llms = join(dist, 'llms.txt');
if (existsSync(llms)) {
  const origin = 'https://spritesheet-to-animation.pages.dev';
  for (const match of readFileSync(llms, 'utf8').matchAll(/\((https?:\/\/[^)]+)\)/g)) {
    if (!match[1].startsWith(origin)) continue;
    const path = new URL(match[1]).pathname;
    if (!resolves(path)) problems.push(`llms.txt: ${match[1]}`);
  }
}

if (problems.length > 0) {
  console.error('Broken internal links:');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log(`Checked ${pages.length} pages - all internal links resolve.`);
