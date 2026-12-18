import type { DecodedImage } from './bmp';

/** Minimal spec-based TGA reader for uncompressed true-color files. */
export function decodeTga(input: Uint8Array): DecodedImage {
  const idLength = input[0];
  const imageType = input[2];
  if (imageType !== 2) throw new Error('Expected uncompressed true-color TGA');

  const width = input[12] | (input[13] << 8);
  const height = input[14] | (input[15] << 8);
  const depth = input[16];
  const descriptor = input[17];
  const topDown = (descriptor & 0x20) !== 0;
  const bytesPerPixel = depth / 8;
  const start = 18 + idLength;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const sourceY = topDown ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const source = start + (sourceY * width + x) * bytesPerPixel;
      const destination = (y * width + x) * 4;
      data[destination] = input[source + 2];
      data[destination + 1] = input[source + 1];
      data[destination + 2] = input[source];
      data[destination + 3] = bytesPerPixel === 4 ? input[source + 3] : 255;
    }
  }

  return { width, height, data };
}
