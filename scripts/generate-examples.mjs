// Generates the example assets used on the converter pages by driving the
// real converter: one output per format from the bundled slime sheet.
// Run after `npm run build`:
//   node scripts/generate-examples.mjs
import { readFile, writeFile } from 'node:fs/promises';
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

  const convert = async (format, outFile) => {
    await page.goto(base);
    await page.locator('[data-hydrated="true"]').waitFor();
    await page.getByRole('button', { name: 'Try the slime' }).click();
    await page.getByLabel('Format').selectOption(format);
    const downloading = page.waitForEvent('download');
    await page.locator('.button--full').click();
    const download = await downloading;
    await download.saveAs(outFile);
    console.log(`wrote ${outFile}`);
  };

  // One real output per export option.
  await convert('gif', join(samples, 'slime.gif'));
  await convert('apng', join(samples, 'slime-apng.png'));
  await convert('webp-animated', join(samples, 'slime-animated.webp'));
  await convert('aseprite', join(samples, 'slime.aseprite'));
  await convert('flic', join(samples, 'slime.flc'));
  await convert('pixly', join(samples, 'slime-pixly.zip'));
  await convert('png-frames', join(samples, 'slime-png-frames.zip'));
  await convert('webp-frames', join(samples, 'slime-webp-frames.zip'));
  await convert('jpeg-frames', join(samples, 'slime-jpeg-frames.zip'));
  await convert('bmp-frames', join(samples, 'slime-bmp-frames.zip'));
  await convert('tga-frames', join(samples, 'slime-tga-frames.zip'));
  await convert('qoi-frames', join(samples, 'slime-qoi-frames.zip'));
  await convert('pcx-frames', join(samples, 'slime-pcx-frames.zip'));
  await convert('ico', join(samples, 'slime-ico-frames.zip'));

  // Mira's walk for the home page figure, as an animated WebP. It is
  // prepared at display size (128 px frames) so the preview stays light;
  // the full-resolution sheet remains the bundled sample.
  const miraSheet = PNG.sync.read(await readFile(join(samples, 'mira-walk.png')));
  const previewSize = 640;
  const preview = new PNG({ width: previewSize, height: previewSize });
  for (let y = 0; y < previewSize; y++) {
    for (let x = 0; x < previewSize; x++) {
      const sourceX = Math.floor((x * miraSheet.width) / previewSize);
      const sourceY = Math.floor((y * miraSheet.height) / previewSize);
      const source = (sourceY * miraSheet.width + sourceX) * 4;
      const destination = (y * previewSize + x) * 4;
      preview.data[destination] = miraSheet.data[source];
      preview.data[destination + 1] = miraSheet.data[source + 1];
      preview.data[destination + 2] = miraSheet.data[source + 2];
      preview.data[destination + 3] = miraSheet.data[source + 3];
    }
  }

  await page.goto(base);
  await page.locator('[data-hydrated="true"]').waitFor();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'mira-preview.png',
    mimeType: 'image/png',
    buffer: PNG.sync.write(preview),
  });
  await page.getByLabel('Columns', { exact: true }).fill('5');
  await page.getByLabel('Rows', { exact: true }).fill('5');
  await page.getByLabel(/^Speed/).fill('24');
  await page.getByLabel('Format').selectOption('webp-animated');
  await page.getByLabel(/^Quality/).fill('70');
  const miraDownload = page.waitForEvent('download');
  await page.locator('.button--full').click();
  await (await miraDownload).saveAs(join(samples, 'mira-walk.webp'));
  console.log(`wrote ${join(samples, 'mira-walk.webp')}`);

  const zipEntries = async (file) =>
    Object.entries(unzipSync(await readFile(file)))
      .filter(([name]) => !name.endsWith('/'))
      .sort(([a], [b]) => a.localeCompare(b));

  // Previews for formats a browser cannot render directly.
  const pngFiles = await zipEntries(join(samples, 'slime-png-frames.zip'));
  const pngFrames = pngFiles
    .filter(([name]) => name.endsWith('.png'))
    .map(([, data]) => PNG.sync.read(Buffer.from(data)));
  await writeFile(join(samples, 'slime-frame.png'), PNG.sync.write(pngFrames[0]));

  const frames = pngFrames;
  const { width, height } = frames[0];
  const strip = new PNG({ width: width * frames.length, height });
  frames.forEach((frame, index) => {
    PNG.bitblt(frame, strip, 0, 0, width, height, index * width, 0);
  });
  await writeFile(join(samples, 'slime-frames.png'), PNG.sync.write(strip));

  const jpegFiles = await zipEntries(join(samples, 'slime-jpeg-frames.zip'));
  const firstJpeg = jpegFiles.find(([name]) => /\.jpe?g$/i.test(name));
  if (firstJpeg) await writeFile(join(samples, 'slime-frame.jpg'), Buffer.from(firstJpeg[1]));

  const webpFiles = await zipEntries(join(samples, 'slime-webp-frames.zip'));
  const firstWebp = webpFiles.find(([name]) => name.endsWith('.webp'));
  if (firstWebp) await writeFile(join(samples, 'slime-frame.webp'), Buffer.from(firstWebp[1]));

  const icoFiles = await zipEntries(join(samples, 'slime-ico-frames.zip'));
  const firstIco = icoFiles.find(([name]) => name.endsWith('.ico'));
  if (firstIco) await writeFile(join(samples, 'slime.ico'), Buffer.from(firstIco[1]));
} finally {
  await browser.close();
  server.close();
}
