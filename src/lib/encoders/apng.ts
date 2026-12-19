import { zlibSync } from 'fflate';
import type { SpriteProject } from '../spritesheet/types';
import { assertFrames, type EncodedFile } from './types';

export interface ApngOptions {
  /** Loop forever (default) or play the animation once. */
  loop?: boolean;
  name?: string;
}

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

/**
 * RGBA scanlines with filter 0 for one frame, compressed as a zlib stream.
 *
 * Every APNG frame must use the same bit depth and color type as IHDR, so
 * this deliberately always writes 8-bit RGBA instead of letting a PNG codec
 * choose RGB for opaque frames.
 */
function compressFrame(project: SpriteProject, index: number): Uint8Array {
  const { width, height } = project;
  const frame = project.frames[index];
  const rowBytes = width * 4;
  const raw = new Uint8Array(height * (rowBytes + 1));

  for (let y = 0; y < height; y++) {
    const destination = y * (rowBytes + 1);
    raw[destination] = 0; // filter: none
    raw.set(frame.data.subarray(y * rowBytes, (y + 1) * rowBytes), destination + 1);
  }

  return zlibSync(raw, { level: 6 });
}

/**
 * One animated PNG (APNG): lossless frames with full alpha.
 *
 * APNG is a regular PNG with acTL/fcTL/fdAT chunks, so any PNG reader shows
 * the first frame and APNG-aware viewers play the rest. The container is
 * assembled here so every frame shares one IHDR color type.
 */
export function encodeApng(project: SpriteProject, options: ApngOptions = {}): EncodedFile {
  assertFrames(project.frames);
  if (project.width < 1 || project.height < 1) {
    throw new Error('APNG frames must be at least 1x1.');
  }
  if (
    project.frames.some((frame) => frame.width !== project.width || frame.height !== project.height)
  ) {
    throw new Error('Every APNG frame must be the same size as the canvas.');
  }

  const animated = project.frames.length > 1;
  const parts: Uint8Array[] = [PNG_SIGNATURE];

  const ihdr = new Uint8Array(13);
  writeUint32(ihdr, 0, project.width);
  writeUint32(ihdr, 4, project.height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  parts.push(serializeChunk('IHDR', ihdr));

  if (animated) {
    const actl = new Uint8Array(8);
    writeUint32(actl, 0, project.frames.length);
    writeUint32(actl, 4, options.loop === false ? 1 : 0);
    parts.push(serializeChunk('acTL', actl));
  }

  let sequence = 0;
  for (let index = 0; index < project.frames.length; index++) {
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

    const compressed = compressFrame(project, index);
    if (index === 0) {
      parts.push(serializeChunk('IDAT', compressed));
    } else {
      const fdat = new Uint8Array(4 + compressed.length);
      writeUint32(fdat, 0, sequence++);
      fdat.set(compressed, 4);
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
