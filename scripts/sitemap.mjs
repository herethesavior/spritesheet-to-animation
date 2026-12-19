// Publishes /sitemap.xml, the conventional location search consoles check.
// @astrojs/sitemap writes an index plus numbered children; a small site gets
// the child's URL set directly, so the file is a plain sitemap.
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
const indexPath = join(dist, 'sitemap-index.xml');

if (!existsSync(indexPath)) {
  console.error('sitemap: dist/sitemap-index.xml is missing - is @astrojs/sitemap enabled?');
  process.exit(1);
}

const index = readFileSync(indexPath, 'utf8');
const children = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

if (children.length === 0) {
  console.error('sitemap: the sitemap index lists no sitemaps.');
  process.exit(1);
}

if (children.length === 1) {
  const child = join(dist, new URL(children[0]).pathname.replace(/^\//, ''));
  if (!existsSync(child)) {
    console.error(`sitemap: ${children[0]} is listed in the index but was not built.`);
    process.exit(1);
  }
  copyFileSync(child, join(dist, 'sitemap.xml'));
  console.log(`sitemap: wrote /sitemap.xml from ${children[0]}`);
} else {
  copyFileSync(indexPath, join(dist, 'sitemap.xml'));
  console.log(`sitemap: wrote /sitemap.xml as an index of ${children.length} sitemaps`);
}
