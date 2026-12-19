import { ByteWriter } from '../binary/writer';
import { resizeFrame } from '../spritesheet/transform';
import type { Frame } from '../spritesheet/types';
import { encodePngBytes } from './png';
import type { EncodedFile } from './types';

export interface IcoOptions {
  name?: string;
  /** Icon sizes in pixels, 1-256. Defaults to the Windows set. */
  sizes?: number[];
}

const DEFAULT_SIZES = [16, 24, 32, 48, 64, 128, 256];

function fitSquare(frame: Frame, size: number): Frame {
  const scale = size / Math.max(frame.width, frame.height);
  const width = Math.max(1, Math.min(size, Math.round(frame.width * scale)));
  const height = Math.max(1, Math.min(size, Math.round(frame.height * scale)));
  const resized = resizeFrame(frame, width, height);
  if (width === size && height === size) return resized;

  const data = new Uint8ClampedArray(size * size * 4);
  const offsetX = Math.floor((size - width) / 2);
  const offsetY = Math.floor((size - height) / 2);
  for (let y = 0; y < height; y++) {
    const source = y * width * 4;
    const destination = ((y + offsetY) * size + offsetX) * 4;
    data.set(resized.data.subarray(source, source + width * 4), destination);
  }

  return { ...frame, width: size, height: size, data };
}

/** Windows icon container with PNG-compressed images at several sizes. */
export function encodeIco(frame: Frame, options: IcoOptions = {}): EncodedFile {
  const sizes = [
    ...new Set(
      (options.sizes ?? DEFAULT_SIZES)
        .map((size) => Math.floor(size))
        .filter((size) => size >= 1 && size <= 256),
    ),
  ].sort((a, b) => a - b);

  if (sizes.length === 0) {
    throw new Error('ICO needs at least one size between 1 and 256 px.');
  }

  const images = sizes.map((size) => {
    const scaled = fitSquare(frame, size);
    return { size, png: encodePngBytes(size, size, scaled.data) };
  });

  const directorySize = 6 + images.length * 16;
  const writer = new ByteWriter(
    directorySize + images.reduce((total, image) => total + image.png.length, 0),
  );

  writer.u16(0); // reserved
  writer.u16(1); // icon
  writer.u16(images.length);

  let offset = directorySize;
  for (const image of images) {
    writer.u8(image.size >= 256 ? 0 : image.size);
    writer.u8(image.size >= 256 ? 0 : image.size);
    writer.u8(0); // palette count
    writer.u8(0); // reserved
    writer.u16(1); // color planes
    writer.u16(32); // bits per pixel
    writer.u32(image.png.length);
    writer.u32(offset);
    offset += image.png.length;
  }

  for (const image of images) writer.bytes(image.png);

  return {
    name: options.name ?? `frame_${String(frame.index).padStart(3, '0')}.ico`,
    mimeType: 'image/x-icon',
    data: writer.finish(),
  };
}
