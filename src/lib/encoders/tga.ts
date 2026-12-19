import { ByteWriter } from '../binary/writer';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export interface TgaOptions {
  name?: string;
}

/** Uncompressed 32-bit TGA, top-left origin. */
export function encodeTga(frame: Frame, options: TgaOptions = {}): EncodedFile {
  if (frame.width < 1 || frame.height < 1 || frame.width > 0xffff || frame.height > 0xffff) {
    throw new Error('TGA frames must be between 1 and 65535 pixels per side.');
  }
  const writer = new ByteWriter(18 + frame.width * frame.height * 4);

  writer.u8(0); // no ID field
  writer.u8(0); // no color map
  writer.u8(2); // uncompressed true-color
  writer.u16(0); // color map origin
  writer.u16(0); // color map length
  writer.u8(0); // color map depth
  writer.u16(0); // x origin
  writer.u16(0); // y origin
  writer.u16(frame.width);
  writer.u16(frame.height);
  writer.u8(32); // BGRA
  writer.u8(0x28); // 8 alpha bits + top-left origin

  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      const offset = (y * frame.width + x) * 4;
      writer.u8(frame.data[offset + 2]);
      writer.u8(frame.data[offset + 1]);
      writer.u8(frame.data[offset]);
      writer.u8(frame.data[offset + 3]);
    }
  }

  return {
    name: options.name ?? `frame_${String(frame.index).padStart(3, '0')}.tga`,
    mimeType: 'image/x-tga',
    data: writer.finish(),
  };
}
