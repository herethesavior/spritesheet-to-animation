import type { DecodedImage } from './bmp';

/** Spec-based QOI reader used to verify the encoder independently. */
export function decodeQoi(input: Uint8Array): DecodedImage & { channels: number } {
  let offset = 0;
  const u8 = () => input[offset++];
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const u32 = () => {
    const value = view.getUint32(offset);
    offset += 4;
    return value;
  };

  if (input[0] !== 0x71 || input[1] !== 0x6f || input[2] !== 0x69 || input[3] !== 0x66) {
    throw new Error('Bad QOI magic');
  }
  offset = 4;
  const width = u32();
  const height = u32();
  const channels = u8();
  u8();

  const index = new Uint8Array(64 * 4);
  let pixel = [0, 0, 0, 255];
  const data = new Uint8ClampedArray(width * height * 4);
  const total = width * height;
  let written = 0;

  while (written < total) {
    const first = u8();
    if (first === 0xfe) {
      pixel = [u8(), u8(), u8(), pixel[3]];
    } else if (first === 0xff) {
      pixel = [u8(), u8(), u8(), u8()];
    } else if ((first & 0xc0) === 0x00) {
      pixel = [...index.slice(first * 4, first * 4 + 4)];
    } else if ((first & 0xc0) === 0x40) {
      pixel = [
        (pixel[0] + ((first >> 4) & 0x03) - 2) & 0xff,
        (pixel[1] + ((first >> 2) & 0x03) - 2) & 0xff,
        (pixel[2] + (first & 0x03) - 2) & 0xff,
        pixel[3],
      ];
    } else if ((first & 0xc0) === 0x80) {
      const second = u8();
      const dg = (first & 0x3f) - 32;
      pixel = [
        (pixel[0] + dg - 8 + (second >> 4)) & 0xff,
        (pixel[1] + dg) & 0xff,
        (pixel[2] + dg - 8 + (second & 0x0f)) & 0xff,
        pixel[3],
      ];
    } else {
      const run = (first & 0x3f) + 1;
      for (let count = 0; count < run && written < total; count++) {
        data.set(pixel, written * 4);
        written++;
      }
      continue;
    }

    const hash = (pixel[0] * 3 + pixel[1] * 5 + pixel[2] * 7 + pixel[3] * 11) % 64;
    index.set(pixel, hash * 4);
    data.set(pixel, written * 4);
    written++;
  }

  return { width, height, data, channels };
}
