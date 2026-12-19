import { applyPalette, quantize } from 'gifenc';
import { ByteWriter } from '../binary/writer';
import { flattenFrame } from '../spritesheet/transform';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export interface PcxOptions {
  name?: string;
  /** PCX has no alpha; transparent pixels become this color. */
  background?: [number, number, number];
}

/** Write one scanline with PCX run-length encoding. */
function writeRleLine(writer: ByteWriter, line: Uint8Array): void {
  let index = 0;
  while (index < line.length) {
    const value = line[index];
    let run = 1;
    while (index + run < line.length && line[index + run] === value && run < 63) run++;

    if (run > 1 || value >= 0xc0) {
      writer.u8(0xc0 | run);
      writer.u8(value);
    } else {
      writer.u8(value);
    }
    index += run;
  }
}

/** 8-bit indexed PCX with a 256-color palette. */
export function encodePcx(frame: Frame, options: PcxOptions = {}): EncodedFile {
  // xmax/ymax and the even bytes-per-line field are all 16-bit.
  if (frame.width < 1 || frame.height < 1 || frame.width > 65534 || frame.height > 65535) {
    throw new Error('PCX frames must be at most 65534 pixels wide and 65535 tall.');
  }
  const flattened = flattenFrame(frame, options.background ?? [255, 255, 255]);
  const palette = quantize(flattened.data, 256, { format: 'rgb565' });
  const indexed = applyPalette(flattened.data, palette, 'rgb565');
  const bytesPerLine = frame.width + (frame.width % 2);

  const writer = new ByteWriter(128 + frame.height * (bytesPerLine + 8) + 769);

  // 128-byte header
  writer.u8(0x0a); // manufacturer
  writer.u8(5); // version
  writer.u8(1); // RLE
  writer.u8(8); // bits per pixel
  writer.u16(0); // xmin
  writer.u16(0); // ymin
  writer.u16(frame.width - 1); // xmax
  writer.u16(frame.height - 1); // ymax
  writer.u16(72); // hdpi
  writer.u16(72); // vdpi
  writer.zeros(48); // 16-color palette
  writer.u8(0); // reserved
  writer.u8(1); // planes
  writer.u16(bytesPerLine);
  writer.u16(1); // palette info
  writer.u16(0); // hscreen
  writer.u16(0); // vscreen
  writer.zeros(54);

  for (let y = 0; y < frame.height; y++) {
    const line = new Uint8Array(bytesPerLine);
    line.set(indexed.subarray(y * frame.width, (y + 1) * frame.width));
    writeRleLine(writer, line);
  }

  writer.u8(0x0c);
  for (let index = 0; index < 256; index++) {
    const color = palette[index] ?? [0, 0, 0];
    writer.u8(color[0]);
    writer.u8(color[1]);
    writer.u8(color[2]);
  }

  return {
    name: options.name ?? `frame_${String(frame.index).padStart(3, '0')}.pcx`,
    mimeType: 'image/x-pcx',
    data: writer.finish(),
  };
}
