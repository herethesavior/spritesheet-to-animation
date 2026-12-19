// Regenerates the display-sized Mira sheet used by the home page examples.
// The source is an indexed 256-color PNG; general-purpose encoders either
// requantize it (sharp palette, upng-js - measurably lossy) or expand it to
// RGBA (3x larger). This keeps the palette intact and resamples by exact
// integer nearest-neighbor sampling, so the output is pixel-identical to the
// source at 1/2 and 1/4 size.
//
//   node scripts/optimize-sample-images.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PNG } from 'pngjs';

const source = PNG.sync.read(readFileSync('public/samples/mira-walk.png'));

// Local CRC32 so the script does not depend on zlib.crc32 (Node 22.2+).
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// Palette in first-seen order; every fully transparent pixel shares one entry.
const palette = [];
const alphas = [];
const lookup = new Map();
const indexOf = (r, g, b, a) => {
  const key = a === 0 ? '0,0,0,0' : `${r},${g},${b},${a}`;
  let index = lookup.get(key);
  if (index === undefined) {
    index = palette.length;
    lookup.set(key, index);
    palette.push(a === 0 ? [0, 0, 0] : [r, g, b]);
    alphas.push(a);
  }
  return index;
};

const indices = new Uint8Array(source.width * source.height);
for (let i = 0; i < indices.length; i++) {
  const o = i * 4;
  indices[i] = indexOf(source.data[o], source.data[o + 1], source.data[o + 2], source.data[o + 3]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Adaptive row filtering; picks the filter with the smallest signed sum. */
function scanlines(image, width, height) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = image.subarray(y * width, (y + 1) * width);
    const previous = y > 0 ? image.subarray((y - 1) * width, y * width) : new Uint8Array(width);
    let best = null;
    let bestCost = Number.POSITIVE_INFINITY;
    for (let filter = 0; filter <= 4; filter++) {
      const out = Buffer.alloc(width + 1);
      out[0] = filter;
      let cost = 0;
      for (let x = 0; x < width; x++) {
        const a = x > 0 ? row[x - 1] : 0;
        const b = previous[x];
        const c = x > 0 ? previous[x - 1] : 0;
        const predictor =
          filter === 0
            ? 0
            : filter === 1
              ? a
              : filter === 2
                ? b
                : filter === 3
                  ? (a + b) >> 1
                  : paeth(a, b, c);
        const value = (row[x] - predictor) & 0xff;
        out[x + 1] = value;
        cost += value < 128 ? value : 256 - value;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = out;
      }
    }
    rows.push(best);
  }
  return Buffer.concat(rows);
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([length, body, crc]);
}

function encodeIndexed(image, width, height) {
  if (palette.length > 256) {
    throw new Error(`Palette has ${palette.length} colors; indexed PNG supports at most 256.`);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 3; // indexed color

  let lastAlpha = alphas.length - 1;
  while (lastAlpha > 0 && alphas[lastAlpha] === 255) lastAlpha--;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from(palette.flat())),
    ...(lastAlpha > 0 ? [chunk('tRNS', Buffer.from(alphas.slice(0, lastAlpha + 1)))] : []),
    chunk('IDAT', deflateSync(scanlines(image, width, height), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [320, 640]) {
  const factor = source.width / size;
  const scaled = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      scaled[y * size + x] =
        indices[Math.floor(y * factor) * source.width + Math.floor(x * factor)];
    }
  }

  const output = encodeIndexed(scaled, size, size);

  // Prove the round trip against the expected nearest-neighbor sample.
  const decoded = PNG.sync.read(output);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const expected = indices[Math.floor(y * factor) * source.width + Math.floor(x * factor)];
      const o = (y * size + x) * 4;
      if (
        decoded.data[o] !== palette[expected][0] ||
        decoded.data[o + 1] !== palette[expected][1] ||
        decoded.data[o + 2] !== palette[expected][2] ||
        decoded.data[o + 3] !== alphas[expected]
      ) {
        throw new Error(`Pixel mismatch at ${x},${y} for ${size}px`);
      }
    }
  }

  const path = `public/samples/mira-walk-${size}.png`;
  writeFileSync(path, output);
  console.log(`wrote ${path} (${(output.length / 1024).toFixed(1)} KB)`);
}
