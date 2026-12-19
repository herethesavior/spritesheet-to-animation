import type { SpriteProject } from '../spritesheet/types';
import { encodeWithCanvas } from './canvas';
import { assertFrames, type EncodedFile, type ProgressFn } from './types';

export interface AnimatedWebpOptions {
  /** 0-1, passed to the browser's lossy WebP encoder. */
  quality?: number;
  /** Loop forever (default) or play the animation once. */
  loop?: boolean;
  name?: string;
  onProgress?: ProgressFn;
}

export interface RiffChunk {
  type: string;
  data: Uint8Array;
}

export interface WebpFrame {
  /** Image payload chunks of a still WebP: ALPH plus VP8, or VP8L. */
  chunks: RiffChunk[];
  /** The complete still file, used when there is only one frame. */
  file: Uint8Array;
  durationMs: number;
}

const ascii = (bytes: Uint8Array, offset: number): string =>
  String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function writeUint32LE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 255;
  bytes[offset + 1] = (value >>> 8) & 255;
  bytes[offset + 2] = (value >>> 16) & 255;
  bytes[offset + 3] = (value >>> 24) & 255;
}

function writeUint24LE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 255;
  bytes[offset + 1] = (value >>> 8) & 255;
  bytes[offset + 2] = (value >>> 16) & 255;
}

/** Split a WebP file into its RIFF chunks. */
export function parseWebp(bytes: Uint8Array): RiffChunk[] {
  if (bytes.length < 12 || ascii(bytes, 0) !== 'RIFF' || ascii(bytes, 8) !== 'WEBP') {
    throw new Error('Not a WebP file.');
  }

  const chunks: RiffChunk[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset);
    const size = readUint32LE(bytes, offset + 4);
    const start = offset + 8;
    if (start + size > bytes.length) throw new Error('Truncated WebP chunk.');
    chunks.push({ type, data: bytes.subarray(start, start + size) });
    offset = start + size + (size % 2);
  }
  return chunks;
}

/** The chunks that make up one frame's picture, without container metadata. */
export function frameChunks(webp: Uint8Array): RiffChunk[] {
  return parseWebp(webp).filter(
    (chunk) => chunk.type === 'VP8 ' || chunk.type === 'VP8L' || chunk.type === 'ALPH',
  );
}

function serializeChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + data.length + (data.length % 2));
  for (let index = 0; index < 4; index++) out[index] = type.charCodeAt(index);
  writeUint32LE(out, 4, data.length);
  out.set(data, 8);
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/**
 * Assemble an animated WebP from still-frame payloads.
 *
 * WebP animation is a RIFF container: VP8X (animation flag, canvas size),
 * ANIM (background color, loop count) and one ANMF per frame. Each ANMF
 * wraps the same chunks a still image uses, so the browser codec does the
 * compression and this only writes the container.
 */
export function muxAnimatedWebp(
  frames: WebpFrame[],
  width: number,
  height: number,
  options: { loop?: boolean } = {},
): Uint8Array {
  if (frames.length === 0) throw new Error('No frames to encode.');
  if (width < 1 || height < 1) throw new Error('The canvas must be at least 1x1.');
  // The canvas size is stored as 24-bit "width minus one" fields.
  if (width > 0x1000000 || height > 0x1000000) {
    throw new Error('The canvas is too large for WebP.');
  }

  const hasAlpha = frames.some((frame) =>
    frame.chunks.some((chunk) => chunk.type === 'ALPH' || chunk.type === 'VP8L'),
  );

  const parts: Uint8Array[] = [];

  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x02 | (hasAlpha ? 0x10 : 0); // animation, alpha
  writeUint24LE(vp8x, 4, width - 1);
  writeUint24LE(vp8x, 7, height - 1);
  parts.push(serializeChunk('VP8X', vp8x));

  const anim = new Uint8Array(6);
  // Background color 0 (transparent), then the loop count (0 = forever).
  const loopCount = options.loop === false ? 1 : 0;
  anim[4] = loopCount & 255;
  anim[5] = (loopCount >>> 8) & 255;
  parts.push(serializeChunk('ANIM', anim));

  for (const frame of frames) {
    const header = new Uint8Array(16);
    writeUint24LE(header, 0, 0); // frame x
    writeUint24LE(header, 3, 0); // frame y
    writeUint24LE(header, 6, width - 1);
    writeUint24LE(header, 9, height - 1);
    writeUint24LE(header, 12, Math.min(Math.round(frame.durationMs), 0xffffff));
    header[15] = 0x02; // do not blend, dispose to nothing (full-canvas frames)

    const payload = frame.chunks.map((chunk) => serializeChunk(chunk.type, chunk.data));
    parts.push(serializeChunk('ANMF', concat([header, ...payload])));
  }

  const body = concat(parts);
  const out = new Uint8Array(12 + body.length);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  writeUint32LE(out, 4, 4 + body.length);
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  out.set(body, 12);
  return out;
}

/**
 * Encode one animated WebP. Frames go through the browser's WebP codec;
 * the muxer above joins them. Falls back to a still file for one frame.
 */
export async function encodeAnimatedWebp(
  project: SpriteProject,
  options: AnimatedWebpOptions = {},
): Promise<EncodedFile> {
  assertFrames(project.frames);

  const frames: WebpFrame[] = [];
  for (let index = 0; index < project.frames.length; index++) {
    const still = await encodeWithCanvas(project.frames[index], 'image/webp', {
      quality: options.quality,
    });
    frames.push({
      chunks: frameChunks(still.data),
      file: still.data,
      durationMs: project.frames[index].durationMs,
    });
    options.onProgress?.(
      (index + 1) / project.frames.length,
      `Encoding frame ${index + 1} of ${project.frames.length}`,
    );
  }

  if (frames.length === 1) {
    return { name: options.name ?? 'animation.webp', mimeType: 'image/webp', data: frames[0].file };
  }

  return {
    name: options.name ?? 'animation.webp',
    mimeType: 'image/webp',
    data: muxAnimatedWebp(frames, project.width, project.height, { loop: options.loop }),
  };
}
