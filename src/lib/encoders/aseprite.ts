import { zlibSync } from 'fflate';
import { ByteWriter } from '../binary/writer';
import type { AnimationTag, SpriteProject, TagDirection } from '../spritesheet/types';
import { assertFrames, type EncodedFile, type ProgressFn } from './types';

export interface AsepriteOptions {
  layerName?: string;
  /** Extra tags to write into the file. */
  tags?: AnimationTag[];
  onProgress?: ProgressFn;
}

const HEADER_SIZE = 128;
const MAGIC = 0xa5e0;
const FRAME_MAGIC = 0xf1fa;

const LAYER_CHUNK = 0x2004;
const CEL_CHUNK = 0x2005;
const TAGS_CHUNK = 0x2018;

function directionCode(direction: TagDirection): number {
  switch (direction) {
    case 'reverse':
      return 1;
    case 'pingpong':
      return 2;
    case 'pingpong-reverse':
      return 3;
    default:
      return 0;
  }
}

/**
 * Write a minimal, valid Aseprite file: one RGBA layer, one compressed cel
 * per frame, per-frame durations, and optional animation tags.
 *
 * Spec: https://github.com/aseprite/aseprite/blob/main/docs/ase-file-specs.md
 */
export function encodeAseprite(project: SpriteProject, options: AsepriteOptions = {}): EncodedFile {
  assertFrames(project.frames);
  if (project.frames.length > 0xffff) {
    throw new Error('Aseprite supports at most 65535 frames.');
  }
  if (
    project.width < 1 ||
    project.height < 1 ||
    project.width > 0xffff ||
    project.height > 0xffff
  ) {
    throw new Error('Aseprite frames must be between 1 and 65535 pixels.');
  }
  for (const frame of project.frames) {
    if (frame.width !== project.width || frame.height !== project.height) {
      throw new Error('Every Aseprite frame must be the same size.');
    }
  }

  const tags = options.tags ?? project.tags;
  const writer = new ByteWriter(HEADER_SIZE * 2 + project.frames.length * 256);

  // --- Header (128 bytes) ---
  writer.u32(0); // file size, patched later
  writer.u16(MAGIC);
  writer.u16(project.frames.length);
  writer.u16(project.width);
  writer.u16(project.height);
  writer.u16(32); // RGBA
  writer.u32(1); // flags: layer opacity is valid
  writer.u16(100); // deprecated speed
  writer.u32(0);
  writer.u32(0);
  writer.u8(0); // transparent palette index
  writer.zeros(3);
  writer.u16(0); // palette colors
  writer.u8(0); // pixel ratio width
  writer.u8(0); // pixel ratio height
  writer.i16(0); // grid x
  writer.i16(0); // grid y
  writer.u16(project.width); // grid width
  writer.u16(project.height); // grid height
  writer.zeros(84);

  project.frames.forEach((frame, index) => {
    const frameStart = writer.length;
    const hasMeta = index === 0;
    const chunkCount = 1 + (hasMeta ? 1 + (tags.length > 0 ? 1 : 0) : 0);

    writer.u32(0); // frame size, patched later
    writer.u16(FRAME_MAGIC);
    // Old chunk-count field. It must hold the real count: LibreSprite reads
    // only this field, and Aseprite switches to the new field only when this
    // one is 0xFFFF *and* smaller than the new count.
    writer.u16(chunkCount);
    writer.u16(Math.min(0xffff, Math.max(0, Math.round(frame.durationMs))));
    writer.u16(0);
    writer.u32(chunkCount);

    if (hasMeta) {
      // Layer chunk
      const layerStart = writer.length;
      writer.u32(0);
      writer.u16(LAYER_CHUNK);
      writer.u16(1 | 2); // visible + editable
      writer.u16(0); // normal image layer
      writer.u16(0); // child level
      writer.u16(project.width); // default width (ignored)
      writer.u16(project.height); // default height (ignored)
      writer.u16(0); // normal blend mode
      writer.u8(255); // opacity
      writer.zeros(3);
      writer.string(options.layerName ?? 'Frames');
      writer.patchU32(layerStart, writer.length - layerStart);

      // Tags chunk
      if (tags.length > 0) {
        const tagsStart = writer.length;
        writer.u32(0);
        writer.u16(TAGS_CHUNK);
        writer.u16(tags.length);
        writer.zeros(8);
        for (const tag of tags) {
          writer.u16(tag.from);
          writer.u16(tag.to);
          writer.u8(directionCode(tag.direction));
          writer.u16(0); // repeat: unspecified
          writer.zeros(6);
          writer.u8(255); // tag color R
          writer.u8(90); // G
          writer.u8(31); // B
          writer.u8(0);
          writer.string(tag.name);
        }
        writer.patchU32(tagsStart, writer.length - tagsStart);
      }
    }

    // Cel chunk (compressed image)
    const celStart = writer.length;
    writer.u32(0);
    writer.u16(CEL_CHUNK);
    writer.u16(0); // layer index
    writer.i16(0); // x
    writer.i16(0); // y
    writer.u8(255); // opacity
    writer.u16(2); // compressed image
    writer.i16(0); // z-index
    writer.zeros(5);
    writer.u16(frame.width);
    writer.u16(frame.height);
    writer.bytes(
      zlibSync(new Uint8Array(frame.data.buffer, frame.data.byteOffset, frame.data.byteLength), {
        level: 6,
      }),
    );
    writer.patchU32(celStart, writer.length - celStart);

    writer.patchU32(frameStart, writer.length - frameStart);
    options.onProgress?.((index + 1) / project.frames.length, `Writing frame ${index + 1}`);
  });

  writer.patchU32(0, writer.length);

  return {
    name: 'animation.aseprite',
    mimeType: 'application/octet-stream',
    data: writer.finish(),
  };
}
