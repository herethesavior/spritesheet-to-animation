import type { Frame, RgbaImage } from '../src/lib/spritesheet/types';

export type Pixel = [number, number, number, number];

/** Build an RGBA image from a per-pixel painter. */
export function makeImage(
  width: number,
  height: number,
  paint: (x: number, y: number) => Pixel,
): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = paint(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = a;
    }
  }
  return { width, height, data };
}

export function solidImage(width: number, height: number, pixel: Pixel): RgbaImage {
  return makeImage(width, height, () => pixel);
}

/** A frame filled with one color. */
export function solidFrame(index: number, pixel: Pixel, size = 2, durationMs = 100): Frame {
  const image = solidImage(size, size, pixel);
  return {
    index,
    width: size,
    height: size,
    data: image.data,
    durationMs,
  };
}

/** Read one pixel from RGBA data. */
export function pixelAt(data: Uint8ClampedArray, width: number, x: number, y: number): Pixel {
  const offset = (y * width + x) * 4;
  return [data[offset], data[offset + 1], data[offset + 2], data[offset + 3]];
}
