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

function generateOg(slime) {
  const width = 1200;
  const height = 630;
  const png = createPng(width, height);

  // Warm paper background.
  fillRect(png, 0, 0, width, height, [247, 245, 240, 255]);

  // Checkerboard band across the bottom third.
  const cell = 30;
  for (let y = 430; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      const even = ((x / cell) | 0) % 2 === ((y / cell) | 0) % 2;
      if (even) fillRect(png, x, y, cell, cell, [239, 233, 223, 255]);
    }
  }

  // A row of scaled slime frames.
  const sourceFrames = [0, 2, 4];
  sourceFrames.forEach((frameIndex, i) => {
    const sourceX = (frameIndex % 4) * 32;
    const sourceY = Math.floor(frameIndex / 4) * 32;
    const scale = 5;
    const destX = 130 + i * 220;
    const destY = 150;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const offset = ((sourceY + y) * slime.width + sourceX + x) << 2;
        const color = [
          slime.data[offset],
          slime.data[offset + 1],
          slime.data[offset + 2],
          slime.data[offset + 3],
        ];
        if (color[3] === 0) continue;
        fillRect(png, destX + x * scale, destY + y * scale, scale, scale, color);
      }
    }
  });

  // Pixel arrow.
  const arrow = [255, 90, 31, 255];
  const ax = 800;
  const ay = 250;
  fillRect(png, ax, ay + 40, 220, 60, arrow);
  for (let step = 0; step < 6; step++) {
    fillRect(png, ax + 220 + step * 20, ay + 40 - (step + 1) * 10, 20, 60 + (step + 1) * 20, arrow);
  }

  // Corner pixels for a little identity.
  fillRect(png, 60, 60, 18, 18, [22, 19, 15, 255]);
  fillRect(png, 86, 60, 18, 18, arrow);
  fillRect(png, 60, 86, 18, 18, arrow);
  fillRect(png, 86, 86, 18, 18, [22, 19, 15, 255]);

  const out = resolve(root, 'public/og.png');
  writeFileSync(out, PNG.sync.write(png));
}

const slime = generateSample();
generateOg(slime);
console.log('Wrote public/samples/slime.png and public/og.png');
