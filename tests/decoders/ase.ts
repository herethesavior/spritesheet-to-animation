import { unzlibSync } from 'fflate';

export interface DecodedAsepriteFrame {
  durationMs: number;
  pixels: Uint8ClampedArray;
}

export interface DecodedAseprite {
  width: number;
  height: number;
  frames: DecodedAsepriteFrame[];
  layers: string[];
  tags: { name: string; from: number; to: number; direction: number }[];
}

/**
 * Independent, spec-driven reader for the subset of .ase we write.
 * Used only by tests, so an encoder bug can't hide behind shared code.
 */
export function decodeAseprite(input: Uint8Array): DecodedAseprite {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  let offset: number = 0;

  const u8 = () => view.getUint8(offset++);
  const u16 = () => {
    const value = view.getUint16(offset, true);
    offset += 2;
    return value;
  };
  const i16 = () => {
    const value = view.getInt16(offset, true);
    offset += 2;
    return value;
  };
  const u32 = () => {
    const value = view.getUint32(offset, true);
    offset += 4;
    return value;
  };
  const skip = (count: number) => {
    offset += count;
  };
  const text = () => {
    const length = u16();
    const value = new TextDecoder().decode(input.subarray(offset, offset + length));
    offset += length;
    return value;
  };

  const fileSize = u32();
  if (fileSize !== input.length) throw new Error(`Bad file size: ${fileSize} != ${input.length}`);
  if (u16() !== 0xa5e0) throw new Error('Bad ASE magic');
  const frameCount = u16();
  const width = u16();
  const height = u16();
  if (u16() !== 32) throw new Error('Expected RGBA depth');
  u32();
  u16();
  u32();
  u32();
  u8();
  skip(3);
  u16();
  u8();
  u8();
  i16();
  i16();
  u16();
  u16();
  skip(84);
  if (offset !== 128) throw new Error(`Header is ${offset} bytes, expected 128`);

  const frames: DecodedAsepriteFrame[] = [];
  const layers: string[] = [];
  const tags: DecodedAseprite['tags'] = [];

  for (let frame = 0; frame < frameCount; frame++) {
    const frameStart: number = offset;
    const frameSize = u32();
    if (u16() !== 0xf1fa) throw new Error('Bad frame magic');
    const oldChunks = u16();
    const durationMs = u16();
    skip(2);
    const newChunks = u32();
    // Exactly how Aseprite resolves the two chunk-count fields.
    const chunkCount = oldChunks === 0xffff && oldChunks < newChunks ? newChunks : oldChunks;
    let pixels: Uint8ClampedArray | null = null;

    for (let chunk = 0; chunk < chunkCount; chunk++) {
      const chunkStart = offset;
      const chunkSize = u32();
      const type = u16();

      if (type === 0x2004) {
        u16();
        u16();
        u16();
        u16();
        u16();
        u16();
        u8();
        skip(3);
        layers.push(text());
      } else if (type === 0x2018) {
        const count = u16();
        skip(8);
        for (let index = 0; index < count; index++) {
          const from = u16();
          const to = u16();
          const direction = u8();
          u16();
          skip(6);
          skip(3);
          u8();
          tags.push({ name: text(), from, to, direction });
        }
      } else if (type === 0x2005) {
        u16();
        i16();
        i16();
        u8();
        const celType = u16();
        i16();
        skip(5);
        const celWidth = u16();
        const celHeight = u16();
        if (celType !== 2) throw new Error('Expected compressed cel');
        if (celWidth !== width || celHeight !== height) throw new Error('Bad cel size');
        const raw = unzlibSync(input.subarray(offset, chunkStart + chunkSize));
        pixels = new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.byteLength);
      }

      offset = chunkStart + chunkSize;
    }

    if (!pixels) throw new Error(`Frame ${frame} has no cel`);
    frames.push({ durationMs, pixels });
    if (offset !== frameStart + frameSize) throw new Error('Frame size mismatch');
  }

  return { width, height, frames, layers, tags };
}
