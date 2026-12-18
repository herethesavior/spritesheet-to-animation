import UPNG from 'upng-js';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export interface PngOptions {
  name?: string;
}

/** Encode one frame as a lossless RGBA PNG. */
export function encodePng(frame: Frame, options: PngOptions = {}): EncodedFile {
  const rgba = frame.data.buffer.slice(
    frame.data.byteOffset,
    frame.data.byteOffset + frame.data.byteLength,
  );
  const png = UPNG.encode([rgba as ArrayBuffer], frame.width, frame.height, 0);

  return {
    name: options.name ?? `frame_${String(frame.index).padStart(3, '0')}.png`,
    mimeType: 'image/png',
    data: new Uint8Array(png),
  };
}

/** Every frame as its own PNG, in sequence. */
export function encodePngFrames(frames: Frame[], prefix = 'frame'): EncodedFile[] {
  return frames.map((frame, index) =>
    encodePng(frame, {
      name: `${prefix}_${String(index).padStart(3, '0')}.png`,
    }),
  );
}
