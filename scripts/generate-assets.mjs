// Generates the bundled sample spritesheet and the OG image.
// Run with: node scripts/generate-assets.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function createPng(width, height) {
  const png = new PNG({ width, height });
  png.data.fill(0);
  return png;
}

function setPixel(png, x, y, color) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= png.width || py >= png.height) return;
  const offset = (png.width * py + px) << 2;
  png.data[offset] = color[0];
  png.data[offset + 1] = color[1];
  png.data[offset + 2] = color[2];
  png.data[offset + 3] = color[3] ?? 255;
}

function fillRect(png, x, y, width, height, color) {
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) setPixel(png, x + col, y + row, color);
  }
}

function fillEllipse(png, cx, cy, rx, ry, color) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPixel(png, x, y, color);
    }
  }
}

const OUTLINE = [24, 74, 51, 255];
const BODY = [96, 214, 148, 255];
const LIGHT = [176, 244, 205, 255];
const EYE = [14, 32, 24, 255];
const SHINE = [255, 255, 255, 255];

/** Draw one slime frame at (ox, oy). */
function drawSlime(png, ox, oy, frame) {
  const t = (frame / 8) * Math.PI * 2;
  const squash = Math.sin(t) * 0.16;
  const bounce = Math.abs(Math.sin(t)) * 4;
  const cx = ox + 16;
  const cy = oy + 20 - bounce;
  const rx = 9 * (1 + squash);
  const ry = 8 * (1 - squash);

  fillEllipse(png, cx, cy, rx + 1.5, ry + 1.5, OUTLINE);
  fillEllipse(png, cx, cy, rx, ry, BODY);

  // Top-left highlight.
  fillEllipse(png, cx - rx * 0.35, cy - ry * 0.4, rx * 0.34, ry * 0.26, LIGHT);

  // Eyes.
  const eyeY = cy - 1;
  fillRect(png, cx - 5, eyeY, 2, 3, EYE);
  fillRect(png, cx + 3, eyeY, 2, 3, EYE);
  setPixel(png, cx - 5, eyeY, SHINE);
  setPixel(png, cx + 3, eyeY, SHINE);

  // Mouth.
  fillRect(png, cx - 1, cy + 3, 3, 1, EYE);
}

function generateSample() {
  const frame = 32;
  const columns = 4;
  const rows = 2;
  const png = createPng(frame * columns, frame * rows);

  for (let i = 0; i < columns * rows; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    drawSlime(png, col * frame, row * frame, i);
  }

  const out = resolve(root, 'public/samples/slime.png');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, PNG.sync.write(png));
  return png;
}

generateSample();
console.log('Wrote public/samples/slime.png');
