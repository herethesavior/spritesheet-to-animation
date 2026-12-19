import UPNG from 'upng-js';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export interface PngBytesOptions {
  /** Force RGBA output (no palette), as APNG frames require. */
  forbidPlte?: boolean;
}

/** True when every chunk fits and the stream ends with an empty IEND. */
function isCompletePng(bytes: Uint8Array): boolean {
  if (bytes.length < 20) return false;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    return false;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    if (offset + 12 + length > bytes.length) return false;
    if (type === 'IEND') return length === 0;
    offset += 12 + length;
  }
  return false;
}

/**
 * Encode RGBA pixels as PNG.
 *
 * UPNG sizes its output buffer as raw bytes + 100, which truncates
 * incompressible frames (a noisy 32x32 image is enough). Each retry passes a
 * padded copy of the frame: UPNG ignores bytes past the pixels but sizes its
 * buffer from the input length. The result is validated before it is returned,
 * so a truncation can never reach a download.
 */
export function encodePngBytes(
  width: number,
  height: number,
  data: Uint8ClampedArray,
  options: PngBytesOptions = {},
): Uint8Array {
  const raw = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;

  for (const spare of [0, 64 * 1024, 1024 * 1024]) {
    let buffer = raw;
    if (spare > 0) {
      const padded = new Uint8Array(raw.byteLength + spare);
      padded.set(new Uint8Array(raw));
      buffer = padded.buffer;
    }
    const encoded = new Uint8Array(
      UPNG.encode([buffer], width, height, 0, undefined, options.forbidPlte ?? false),
    );
    if (isCompletePng(encoded)) return encoded;
  }

  throw new Error('Could not encode this image as PNG: it is too large or too complex.');
}

/** Encode one frame as a lossless RGBA PNG. */
export function encodePng(frame: Frame, options: { name?: string } = {}): EncodedFile {
  return {
    name: options.name ?? `frame_${String(frame.index).padStart(3, '0')}.png`,
    mimeType: 'image/png',
    data: encodePngBytes(frame.width, frame.height, frame.data),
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
