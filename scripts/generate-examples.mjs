// Generates the example assets on the priority pages by driving the real
// converter: a GIF, an Aseprite project, a WebP frame and a frame strip from
// the bundled sample sheet. Run after `npm run build`:
//   node scripts/generate-examples.mjs
import { readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from '@playwright/test';
import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';

const root = normalize('dist');
const base = 'http://localhost:4399';
const samples = join('public', 'samples');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', base);
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) throw new Error('outside dist');
    const data = await readFile(file);
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    response.end(data);
  } catch {
    response.writeHead(404).end('not found');
  }
});

await new Promise((resolve) => server.listen(4399, resolve));

const browser = await chromium.launch();

try {
  const page = await browser.newPage({ acceptDownloads: true });

  const convert = async (path, button, outFile) => {
    await page.goto(`${base}${path}`);
    await page.locator('[data-hydrated="true"]').waitFor();
    await page.getByRole('button', { name: 'Try a sample sheet' }).click();
    await page.getByRole('button', { name: button }).waitFor();
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: button }).click();
    const download = await downloading;
    await download.saveAs(outFile);
    console.log(`wrote ${outFile}`);
  };

  await convert('/', 'Download GIF', join(samples, 'slime.gif'));
  await convert('/spritesheet-to-aseprite/', 'Download .aseprite', join(samples, 'slime.aseprite'));

  const webpZip = join(samples, 'slime-webp.zip');
  await convert('/spritesheet-to-webp/', 'Download 8 WebPs (ZIP)', webpZip);
  const webpFiles = Object.entries(unzipSync(await readFile(webpZip)))
    .filter(([name]) => name.endsWith('.webp'))
    .sort(([a], [b]) => a.localeCompare(b));
  if (webpFiles.length === 0) throw new Error('no WebP frames in the export');
  await writeFile(join(samples, 'slime-frame.webp'), Buffer.from(webpFiles[0][1]));
  await rm(webpZip);

  const pngZip = join(samples, 'slime-png.zip');
  await convert('/spritesheet-splitter/', 'Download 8 PNGs (ZIP)', pngZip);
  const pngFiles = Object.entries(unzipSync(await readFile(pngZip)))
    .filter(([name]) => name.endsWith('.png'))
    .sort(([a], [b]) => a.localeCompare(b));
  if (pngFiles.length === 0) throw new Error('no PNG frames in the export');
  const frames = pngFiles.map(([, data]) => PNG.sync.read(Buffer.from(data)));
  const { width, height } = frames[0];
  const strip = new PNG({ width: width * frames.length, height });
  frames.forEach((frame, index) => {
    PNG.bitblt(frame, strip, 0, 0, width, height, index * width, 0);
  });
  await writeFile(join(samples, 'slime-frames.png'), PNG.sync.write(strip));
  console.log(`wrote ${join(samples, 'slime-frames.png')} (${frames.length} frames)`);
  await rm(pngZip);
} finally {
  await browser.close();
  server.close();
}
