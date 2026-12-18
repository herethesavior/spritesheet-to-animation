import { ByteWriter } from '../binary/writer';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export interface BmpOptions {
  name?: string;
  /** Keep alpha (32-bit) or composite onto a background (24-bit). */
  alpha?: boolean;
  background?: [number, number, number];
}

/** Uncompressed BMP, bottom-up as the format requires. */
export function encodeBmp(frame: Frame, options: BmpOptions = {}): EncodedFile {
  const withAlpha = options.alpha ?? true;
  const bytesPerPixel = withAlpha ? 4 : 3;
  const rowSize = Math.ceil((frame.width * bytesPerPixel) / 4) * 4;
  const pixelBytes = rowSize * frame.height;
  const fileSize = 14 + 40 + pixelBytes;
  const background = options.background ?? [255, 255, 255];

  const writer = new ByteWriter(fileSize + 16);
  writer.u8(0x42); // B
  writer.u8(0x4d); // M
  writer.u32(fileSize);
  writer.u16(0);
  writer.u16(0);
  writer.u32(14 + 40);

  writer.u32(40);
  writer.u32(frame.width);
  writer.u32(frame.height);
  writer.u16(1);
  writer.u16(bytesPerPixel * 8);
  writer.u32(0); // BI_RGB
  writer.u32(pixelBytes);
  writer.u32(2835); // 72 dpi
  writer.u32(2835);
  writer.u32(0);
  writer.u32(0);

  for (let y = frame.height - 1; y >= 0; y--) {
    for (let x = 0; x < frame.width; x++) {
      const offset = (y * frame.width + x) * 4;
      const alpha = frame.data[offset + 3] / 255;
      const blend = (channel: number, bg: number) =>
        withAlpha ? channel : Math.round(channel * alpha + bg * (1 - alpha));

      writer.u8(blend(frame.data[offset + 2], background[2])); // B
      writer.u8(blend(frame.data[offset + 1], background[1])); // G
      writer.u8(blend(frame.data[offset], background[0])); // R
      if (withAlpha) writer.u8(frame.data[offset + 3]);
    }
    writer.zeros(rowSize - frame.width * bytesPerPixel);
  }

  return {
    name: options.name ?? `frame_${String(frame.index).padStart(3, '0')}.bmp`,
    mimeType: 'image/bmp',
    data: writer.finish(),
  };
}
