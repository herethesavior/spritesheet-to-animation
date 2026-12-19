import UPNG from 'upng-js';
import type { SpriteProject } from '../spritesheet/types';
import { assertFrames, type EncodedFile } from './types';

export interface ApngOptions {
  /** Loop forever (default) or play the animation once. */
  loop?: boolean;
  name?: string;
}

interface PngChunk {
  type: string;
  data: Uint8Array;
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function writeUint32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 255;
  bytes[offset + 1] = (value >>> 16) & 255;
  bytes[offset + 2] = (value >>> 8) & 255;
  bytes[offset + 3] = value & 255;
}

/** CRC-32 over a chunk's type and data, as PNG requires. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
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

function serializeChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  writeUint32(out, 0, data.length);
  for (let index = 0; index < 4; index++) out[4 + index] = type.charCodeAt(index);
  out.set(data, 8);
  writeUint32(out, 8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function readChunks(png: Uint8Array): PngChunk[] {
  const chunks: PngChunk[] = [];
  let offset = 8;
  while (offset + 12 <= png.length) {
    const length = readUint32(png, offset);
    const type = String.fromCharCode(
      png[offset + 4],
      png[offset + 5],
      png[offset + 6],
      png[offset + 7],
    );
    chunks.push({ type, data: png.subarray(offset + 8, offset + 8 + length) });
    offset += 12 + length;
    if (type === 'IEND') break;
  }
  return chunks;
}

/**
 * One frame as a standalone RGBA PNG.
 *
 * PLTE is forbidden so every frame shares the same IHDR colour type; APNG
 * frames must all be compatible with the chunks before the first IDAT.
 */
function encodeFramePng(project: SpriteProject, index: number): Uint8Array {
  const frame = project.frames[index];
  const rgba = frame.data.buffer.slice(
    frame.data.byteOffset,
    frame.data.byteOffset + frame.data.byteLength,
  ) as ArrayBuffer;
  return new Uint8Array(UPNG.encode([rgba], project.width, project.height, 0, undefined, true));
}

/**
 * One animated PNG (APNG): lossless frames with full alpha.
 *
 * APNG is a regular PNG with acTL/fcTL/fdAT chunks, so any PNG reader shows
 * the first frame and APNG-aware viewers play the rest. The container is
 * assembled here rather than by UPNG, whose multi-frame buffer can truncate.
 */
export function encodeApng(project: SpriteProject, options: ApngOptions = {}): EncodedFile {
  assertFrames(project.frames);

  const animated = project.frames.length > 1;
  const firstPng = encodeFramePng(project, 0);
  const firstChunks = readChunks(firstPng);
  const ihdr = firstChunks.find((chunk) => chunk.type === 'IHDR');
  if (!ihdr) throw new Error('PNG encoder did not write an IHDR.');
  const srgb = firstChunks.find((chunk) => chunk.type === 'sRGB');

  const parts: Uint8Array[] = [PNG_SIGNATURE, serializeChunk('IHDR', ihdr.data)];
  if (srgb) parts.push(serializeChunk('sRGB', srgb.data));

  if (animated) {
    const actl = new Uint8Array(8);
    writeUint32(actl, 0, project.frames.length);
    writeUint32(actl, 4, options.loop === false ? 1 : 0);
    parts.push(serializeChunk('acTL', actl));
  }

  let sequence = 0;
  for (let index = 0; index < project.frames.length; index++) {
    const png = index === 0 ? firstPng : encodeFramePng(project, index);
    const chunks = index === 0 ? firstChunks : readChunks(png);
    const idat = concat(chunks.filter((chunk) => chunk.type === 'IDAT').map((chunk) => chunk.data));

    if (animated) {
      const delay = Math.max(0, Math.min(0xffff, Math.round(project.frames[index].durationMs)));
      const fctl = new Uint8Array(26);
      writeUint32(fctl, 0, sequence++);
      writeUint32(fctl, 4, project.width);
      writeUint32(fctl, 8, project.height);
      writeUint32(fctl, 12, 0); // x offset
      writeUint32(fctl, 16, 0); // y offset
      fctl[20] = (delay >>> 8) & 255;
      fctl[21] = delay & 255;
      fctl[22] = 0x03; // delay denominator 1000
      fctl[23] = 0xe8;
      fctl[24] = 0; // dispose: none
      fctl[25] = 0; // blend: source (full-canvas frames replace each other)
      parts.push(serializeChunk('fcTL', fctl));
    }

    if (index === 0) {
      parts.push(serializeChunk('IDAT', idat));
    } else {
      const fdat = new Uint8Array(4 + idat.length);
      writeUint32(fdat, 0, sequence++);
      fdat.set(idat, 4);
      parts.push(serializeChunk('fdAT', fdat));
    }
  }

  parts.push(serializeChunk('IEND', new Uint8Array(0)));

  return {
    name: options.name ?? 'animation.png',
    mimeType: 'image/png',
    data: concat(parts),
  };
}
