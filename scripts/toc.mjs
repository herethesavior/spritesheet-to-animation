// Adds a server-rendered, collapsible table of contents to every guide page.
// Runs after `astro build` (the guides' H2s already carry ids in the source):
//   node scripts/toc.mjs
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const guidesDir = join('dist', 'guides');

const decode = (text) =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

const slugify = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-') || 'section';

const files = [];
const guidesIndex = join(guidesDir, 'index.html');
if (existsSync(guidesIndex)) files.push(guidesIndex);
for (const entry of readdirSync(guidesDir)) {
  const directory = join(guidesDir, entry);
  const file = join(directory, 'index.html');
  if (statSync(directory).isDirectory() && existsSync(file)) files.push(file);
}
for (const name of ['formats', 'about', 'changelog', 'contact', 'privacy', 'terms']) {
  const file = join('dist', name, 'index.html');
  if (existsSync(file)) files.push(file);
}
const formatDir = join('dist', 'formats');
if (existsSync(formatDir)) {
  for (const entry of readdirSync(formatDir)) {
    if (entry === 'index' || entry === 'index.html') continue;
    const file = join(formatDir, entry, 'index.html');
    if (existsSync(file)) files.push(file);
  }
}

let pages = 0;

for (const file of files) {
  const html = readFileSync(file, 'utf8');
  if (html.includes('class="toc"')) continue; // already enhanced

  // Islands render their own headings; only the guide's own sections count.
  const islands = [];
  const masked = html.replace(/<astro-island[\s\S]*?<\/astro-island>/g, (block) => {
    islands.push(block);
    return `___TOC_ISLAND_${islands.length - 1}___`;
  });

  const used = new Set([...masked.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
  const entries = [];

  const withIds = masked.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/g, (match, attributes, inner) => {
    const text = decode(inner.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) return match;

    let id = /\bid="([^"]+)"/.exec(attributes)?.[1];
    if (!id) {
      const base = slugify(text);
      id = base;
      let suffix = 2;
      while (used.has(id)) id = `${base}-${suffix++}`;
      used.add(id);
      entries.push({ id, inner: inner.trim() });
      return `<h2${attributes} id="${id}">${inner}</h2>`;
    }

    entries.push({ id, inner: inner.trim() });
    return match;
  });

  if (entries.length < 1) continue;

  const toc = [
    '<nav class="toc" aria-label="Table of contents"><details open><summary>On this page</summary><ol>',
    ...entries.map((item) => `<li><a href="#${item.id}">${item.inner}</a></li>`),
    '</ol></details></nav>',
  ].join('');

  const restored = withIds.replace(
    /___TOC_ISLAND_(\d+)___/g,
    (match, index) => islands[Number(index)] ?? match,
  );

  const marker = '<div class="container prose">';
  const position = restored.indexOf(marker);
  if (position === -1) {
    console.error(`toc: prose container not found in ${file}`);
    process.exitCode = 1;
    continue;
  }

  const articleEnd = restored.indexOf('</article></main>', position);
  const closeDiv = restored.lastIndexOf('</div>', articleEnd);
  if (articleEnd === -1 || closeDiv === -1 || closeDiv < position) {
    console.error(`toc: prose container end not found in ${file}`);
    process.exitCode = 1;
    continue;
  }

  let inner = restored.slice(position + marker.length, closeDiv);
  let before = restored.slice(0, position);
  const after = restored.slice(closeDiv + '</div>'.length);

  // Guide/content pages: header + sticky TOC aside on desktop, natural stack on mobile.
  // Tool/format pages: keep header position; converter full-width; TOC below converter.
  let header = '';
  const innerHeaderMatch = inner.match(
    /^<header class="(?:guide-page__header|tool-page__header)">[\s\S]*?<\/header>/,
  );
  if (innerHeaderMatch) {
    header = innerHeaderMatch[0];
    inner = inner.slice(innerHeaderMatch[0].length);
  } else {
    const outerHeaderMatch = before.match(
      /<header class="container (?:guide-page__header|tool-page__header)">[\s\S]*?<\/header>\s*$/,
    );
    if (outerHeaderMatch) {
      header = outerHeaderMatch[0].replace(
        /class="container ((?:guide-page__header|tool-page__header))"/,
        'class="$1"',
      );
      before = before.slice(0, outerHeaderMatch.index);
    }
  }

  // For tool pages, pull converter out so it can span full width below header.
  let converter = '';
  const convStart = inner.indexOf('<div class="tool-page__converter">');
  if (convStart !== -1) {
    // find matching closing div for this wrapper (handles nested divs)
    let depth = 0;
    let i = convStart;
    let end = -1;
    while (i < inner.length) {
      const nextOpen = inner.indexOf('<div', i);
      const nextClose = inner.indexOf('</div>', i);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        i = nextOpen + 4;
      } else {
        depth--;
        i = nextClose + 6;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end !== -1) {
      converter = inner.slice(convStart, end);
      inner = inner.slice(0, convStart) + inner.slice(end);
    }
  }

  const isToolLayout = !!converter;
  const isGuidesIndex = file.replace(/\\/g, '/').endsWith('/guides/index.html');
  const layoutClass = isToolLayout
    ? 'container guide-layout guide-layout--tool'
    : isGuidesIndex
      ? 'container guide-layout guide-layout--no-toc'
      : 'container guide-layout';

  const output = isToolLayout
    ? before +
      '<div class="' +
      layoutClass +
      '">' +
      (header ? `<div class="guide-layout__header">${header}</div>` : '') +
      '<div class="guide-layout__converter">' +
      converter +
      '</div>' +
      '<aside class="guide-layout__toc" aria-label="On this page">' +
      toc +
      '</aside>' +
      '<div class="prose guide-layout__content">' +
      inner +
      '</div></div>' +
      after
    : isGuidesIndex
      ? before +
        '<div class="' +
        layoutClass +
        '">' +
        (header ? `<div class="guide-layout__header">${header}</div>` : '') +
        '<div class="prose guide-layout__content">' +
        inner +
        '</div></div>' +
        after
      : before +
        '<div class="' +
        layoutClass +
        '">' +
        (header ? `<div class="guide-layout__header">${header}</div>` : '') +
        '<aside class="guide-layout__toc" aria-label="On this page">' +
        toc +
        '</aside>' +
        '<div class="prose guide-layout__content">' +
        inner +
        '</div></div>' +
        after;

  writeFileSync(file, output);
  pages++;
}

console.log(`toc: added a table of contents to ${pages} pages`);
