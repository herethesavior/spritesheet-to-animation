import { applyPalette } from 'gifenc';
import { ByteWriter } from '../binary/writer';
import { flattenFrame } from '../spritesheet/transform';
import type { Frame, SpriteProject } from '../spritesheet/types';
import { buildSharedPalette } from './palette';
import { assertFrames, type EncodedFile } from './types';

export interface FlicOptions {
  /** `.flc` is general purpose; `.fli` is the classic 320x200 Animator format. */
  variant?: 'flc' | 'fli';
  /** FLIC is indexed and has no alpha; transparent pixels become this color. */
  background?: [number, number, number];
}

const FLI_WIDTH = 320;
const FLI_HEIGHT = 200;
const FRAME_HEADER = 16;

interface ByteRun {
  packets: number;
  data: Uint8Array;
}

/** Classic byte-oriented RLE used by the BYTE_RUN (FLI_BRUN) chunk. */
export function encodeByteRun(line: Uint8Array): ByteRun {
  const out: number[] = [];
  let packets = 0;
  let index = 0;

  while (index < line.length) {
    let run = 1;
    while (index + run < line.length && line[index + run] === line[index] && run < 127) {
      run++;
    }

    if (run >= 2) {
      out.push(run, line[index]);
      index += run;
      packets++;
      continue;
    }

    const start = index;
    index++;
    while (index < line.length && index - start < 127) {
      if (index + 1 < line.length && line[index] === line[index + 1]) break;
      index++;
    }

    const count = index - start;
    out.push(256 - count, ...line.subarray(start, index));
    packets++;
  }

  return { packets, data: Uint8Array.from(out) };
}

/** Center a frame on the fixed 320x200 FLI canvas. */
function padToFli(frame: Frame, background: [number, number, number]): Frame {
  if (frame.width > FLI_WIDTH || frame.height > FLI_HEIGHT) {
    throw new Error('FLI is limited to 320x200. Use FLC for larger frames.');
  }

  const flattened = flattenFrame(frame, background);
  const data = new Uint8ClampedArray(FLI_WIDTH * FLI_HEIGHT * 4);
  for (let offset = 0; offset < data.length; offset += 4) {
    data[offset] = background[0];
    data[offset + 1] = background[1];
    data[offset + 2] = background[2];
    data[offset + 3] = 255;
  }

  const originX = Math.floor((FLI_WIDTH - frame.width) / 2);
  const originY = Math.floor((FLI_HEIGHT - frame.height) / 2);
  for (let y = 0; y < frame.height; y++) {
    const source = y * frame.width * 4;
    const destination = ((originY + y) * FLI_WIDTH + originX) * 4;
    data.set(flattened.data.subarray(source, source + frame.width * 4), destination);
  }

  return { ...frame, width: FLI_WIDTH, height: FLI_HEIGHT, data };
}

/**
 * Write an 8-bit FLIC animation using a global palette and full-frame
 * BYTE_RUN chunks.
 *
 * Spec: https://www.compuphase.com/flic.htm
 */
export function encodeFlic(project: SpriteProject, options: FlicOptions = {}): EncodedFile {
  assertFrames(project.frames);
  if (project.frames.length > 0xffff) {
    throw new Error('FLIC supports at most 65535 frames.');
  }
  const variant = options.variant ?? 'flc';
  const background = options.background ?? [255, 255, 255];
  const frames =
    variant === 'fli' ? project.frames.map((frame) => padToFli(frame, background)) : project.frames;
  const width = frames[0].width;
  const height = frames[0].height;
  if (width > 0xffff || height > 0xffff) {
    throw new Error('FLIC frames must be smaller than 65536 pixels.');
  }
  const flattened = frames.map((frame) => flattenFrame(frame, background));
  const palette = buildSharedPalette(flattened, { format: 'rgb565' });
  const indexed = flattened.map((frame) => applyPalette(frame.data, palette, 'rgb565'));

  const writer = new ByteWriter(128 + frames.length * (FRAME_HEADER + 780 + width * height));

  // --- File header ---
  writer.u32(0); // size, patched later
  writer.u16(variant === 'fli' ? 0xaf11 : 0xaf12);
  writer.u16(frames.length);
  writer.u16(width);
  writer.u16(height);
  writer.u16(8); // depth
  writer.u16(3); // flags
  const averageDuration = frames.reduce((sum, frame) => sum + frame.durationMs, 0) / frames.length;
  writer.u32(
    variant === 'fli'
      ? Math.max(1, Math.round((averageDuration * 70) / 1000)) // jiffies
      : Math.max(1, Math.round(averageDuration)), // milliseconds
  );
  writer.u16(0); // reserved
  writer.u32(0); // created
  writer.u32(0); // creator
  writer.u32(0); // updated
  writer.u32(0); // updater
  writer.u16(1); // aspect x
  writer.u16(1); // aspect y
  writer.u16(0); // ext flags
  writer.u16(0); // keyframes
  writer.u16(0); // total frames
  writer.u32(0); // required memory
  writer.u16(0); // max regions
  writer.u16(0); // transparent levels
  writer.zeros(24); // reserved
  writer.u32(128); // offset to frame 1
  const secondFramePosition = writer.length;
  writer.u32(0); // offset to frame 2, patched later
  writer.zeros(40);

  let secondFrameOffset = 0;

  frames.forEach((frame, frameIndex) => {
    if (frameIndex === 1) secondFrameOffset = writer.length;

    const frameStart = writer.length;
    writer.u32(0); // frame size
    writer.u16(0xf1fa);
    writer.u16(frameIndex === 0 ? 2 : 1); // chunk count
    writer.u16(variant === 'flc' ? Math.min(0xffff, Math.round(frame.durationMs)) : 0); // delay
    writer.u16(0); // reserved
    writer.u16(0); // width override
    writer.u16(0); // height override

    if (frameIndex === 0) {
      const paletteStart = writer.length;
      writer.u32(0);
      // FLI predates the 8-bit palette: it stores 6-bit components in a
      // COLOR_64 chunk. FLC uses the full-range COLOR_256 chunk.
      writer.u16(variant === 'fli' ? 11 : 4);
      writer.u16(1); // one packet
      writer.u8(0); // skip none
      writer.u8(0); // 0 means 256 colors
      for (let index = 0; index < 256; index++) {
        const color = palette[index] ?? [0, 0, 0];
        if (variant === 'fli') {
          writer.u8(Math.min(63, Math.round(color[0] / 4)));
          writer.u8(Math.min(63, Math.round(color[1] / 4)));
          writer.u8(Math.min(63, Math.round(color[2] / 4)));
        } else {
          writer.u8(color[0]);
          writer.u8(color[1]);
          writer.u8(color[2]);
        }
      }
      writer.patchU32(paletteStart, writer.length - paletteStart);
    }

    const lines: ByteRun[] = [];
    let tooManyPackets = false;
    for (let y = 0; y < height; y++) {
      const line = indexed[frameIndex].subarray(y * width, (y + 1) * width);
      const encoded = encodeByteRun(line);
      if (encoded.packets > 255) tooManyPackets = true;
      lines.push(encoded);
    }

    const imageStart = writer.length;
    writer.u32(0);
    if (tooManyPackets) {
      // BYTE_RUN's packet count is one byte per line. For very wide noisy
      // frames, fall back to the uncompressed chunk instead of truncating it.
      writer.u16(16); // FLI_COPY
      writer.bytes(indexed[frameIndex]);
    } else {
      writer.u16(15); // BYTE_RUN
      for (const encoded of lines) {
        writer.u8(encoded.packets);
        writer.bytes(encoded.data);
      }
    }
    if ((writer.length - imageStart) % 2 !== 0) writer.u8(0); // chunks are even-sized
    writer.patchU32(imageStart, writer.length - imageStart);

    writer.patchU32(frameStart, writer.length - frameStart);
  });

  writer.patchU32(secondFramePosition, secondFrameOffset);
  writer.patchU32(0, writer.length);

  return {
    name: variant === 'fli' ? 'animation.fli' : 'animation.flc',
    mimeType: 'video/x-flic',
    data: writer.finish(),
  };
}
