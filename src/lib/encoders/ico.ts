import UPNG from 'upng-js';
import { ByteWriter } from '../binary/writer';
import { resizeFrame } from '../spritesheet/transform';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export interface IcoOptions {
  name?: string;
  /** Icon sizes in pixels, 1-256. Defaults to the Windows set. */
  sizes?: number[];
}

const DEFAULT_SIZES = [16, 24, 32, 48, 64, 128, 256];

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
    const scaled = resizeFrame(frame, size, size);
    const rgba = scaled.data.buffer.slice(
      scaled.data.byteOffset,
      scaled.data.byteOffset + scaled.data.byteLength,
    ) as ArrayBuffer;
    return { size, png: new Uint8Array(UPNG.encode([rgba], size, size, 0)) };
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
