import { ByteWriter } from '../binary/writer';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export interface QoiOptions {
  name?: string;
}

function hasAlpha(data: Uint8ClampedArray): boolean {
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] !== 255) return true;
  }
  return false;
}

/**
 * Quite OK Image format. Lossless, single pass, no external dependency.
 * Spec: https://qoiformat.org/qoi-specification.pdf
 */
export function encodeQoi(frame: Frame, options: QoiOptions = {}): EncodedFile {
  const { width, height, data } = frame;
  const channels = hasAlpha(data) ? 4 : 3;
  const writer = new ByteWriter(width * height * 4 + 22);

  writer.u8(0x71); // q
  writer.u8(0x6f); // o
  writer.u8(0x69); // i
  writer.u8(0x66); // f
  writer.u32be(width);
  writer.u32be(height);
  writer.u8(channels);
  writer.u8(0); // sRGB

  const index = new Uint8Array(64 * 4);
  let previous = [0, 0, 0, 255];
  let run = 0;
  const total = width * height;

  for (let pixel = 0; pixel < total; pixel++) {
    const offset = pixel * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const a = data[offset + 3];

    if (r === previous[0] && g === previous[1] && b === previous[2] && a === previous[3]) {
      run++;
      if (run === 62 || pixel === total - 1) {
        writer.u8(0xc0 | (run - 1));
        run = 0;
      }
      continue;
    }

    if (run > 0) {
      writer.u8(0xc0 | (run - 1));
      run = 0;
    }

    const hash = (r * 3 + g * 5 + b * 7 + a * 11) % 64;
    const indexOffset = hash * 4;
    if (
      index[indexOffset] === r &&
      index[indexOffset + 1] === g &&
      index[indexOffset + 2] === b &&
      index[indexOffset + 3] === a
    ) {
      writer.u8(hash);
    } else {
      index[indexOffset] = r;
      index[indexOffset + 1] = g;
      index[indexOffset + 2] = b;
      index[indexOffset + 3] = a;

      if (a === previous[3]) {
        const dr = r - previous[0];
        const dg = g - previous[1];
        const db = b - previous[2];

        if (dr >= -2 && dr <= 1 && dg >= -2 && dg <= 1 && db >= -2 && db <= 1) {
          writer.u8(0x40 | ((dr + 2) << 4) | ((dg + 2) << 2) | (db + 2));
        } else {
          const drDg = dr - dg;
          const dbDg = db - dg;
          if (dg >= -32 && dg <= 31 && drDg >= -8 && drDg <= 7 && dbDg >= -8 && dbDg <= 7) {
            writer.u8(0x80 | (dg + 32));
            writer.u8(((drDg + 8) << 4) | (dbDg + 8));
          } else {
            writer.u8(0xfe);
            writer.u8(r);
            writer.u8(g);
            writer.u8(b);
          }
        }
      } else {
        writer.u8(0xff);
        writer.u8(r);
        writer.u8(g);
        writer.u8(b);
        writer.u8(a);
      }
    }

    previous = [r, g, b, a];
  }

  writer.zeros(7);
  writer.u8(1);

  return {
    name: options.name ?? `frame_${String(frame.index).padStart(3, '0')}.qoi`,
    mimeType: 'image/qoi',
    data: writer.finish(),
  };
}
