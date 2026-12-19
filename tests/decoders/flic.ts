export interface DecodedFlic {
  type: number;
  width: number;
  height: number;
  speed: number;
  paletteChunkType: number;
  imageChunkTypes: number[];
  frames: Uint8ClampedArray[];
}

/**
 * Independent FLIC reader for the subset we write: 8-bit frames with
 * COLOR_256 and BYTE_RUN chunks.
 */
export function decodeFlic(input: Uint8Array): DecodedFlic {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  let offset: number = 0;
  const u8 = () => input[offset++];
  const i8 = () => view.getInt8(offset++);
  const u16 = () => {
    const value = view.getUint16(offset, true);
    offset += 2;
    return value;
  };
  const u32 = () => {
    const value = view.getUint32(offset, true);
    offset += 4;
    return value;
  };

  const fileSize = u32();
  if (fileSize !== input.length) throw new Error(`Bad FLIC size ${fileSize} != ${input.length}`);
  const type = u16();
  const frameCount = u16();
  const width = u16();
  const height = u16();
  const depth = u16();
  if (depth !== 8) throw new Error('Expected 8-bit FLIC');
  u16(); // flags
  const speed = u32();
  u16();
  u32();
  u32();
  u32();
  u32();
  u16();
  u16();
  u16();
  u16();
  u16();
  u32();
  u16();
  u16();
  offset += 24;
  const oframe1 = u32();
  u32(); // oframe2
  offset += 40;
  if (offset !== 128) throw new Error(`Header is ${offset} bytes`);
  if (oframe1 !== 128) throw new Error('Unexpected first frame offset');

  const palette = new Uint8Array(256 * 3);
  const indexed = new Uint8Array(width * height);
  const frames: Uint8ClampedArray[] = [];
  const imageChunkTypes: number[] = [];
  let paletteChunkType = 0;

  for (let frame = 0; frame < frameCount; frame++) {
    const frameStart: number = offset;
    const frameSize = u32();
    if (u16() !== 0xf1fa) throw new Error('Bad frame magic');
    const chunkCount = u16();
    u16(); // delay
    u16(); // reserved
    u16(); // width override
    u16(); // height override

    for (let chunk = 0; chunk < chunkCount; chunk++) {
      const chunkStart = offset;
      const chunkSize = u32();
      const chunkType = u16();

      if (chunkType === 4 || chunkType === 11) {
        paletteChunkType = chunkType;
        const shift = chunkType === 11 ? 2 : 0;
        const packets = u16();
        let color = 0;
        for (let packet = 0; packet < packets; packet++) {
          color += u8();
          const count = u8() || 256;
          for (let index = 0; index < count; index++) {
            palette[(color + index) * 3] = u8() << shift;
            palette[(color + index) * 3 + 1] = u8() << shift;
            palette[(color + index) * 3 + 2] = u8() << shift;
          }
          color += count;
        }
      } else if (chunkType === 15) {
        imageChunkTypes.push(15);
        for (let y = 0; y < height; y++) {
          u8(); // packet count, ignored
          let x = 0;
          while (x < width) {
            const count = i8();
            if (count >= 0) {
              const value = u8();
              for (let n = 0; n < count; n++) indexed[y * width + x++] = value;
            } else {
              for (let n = 0; n < -count; n++) indexed[y * width + x++] = u8();
            }
          }
        }
      } else if (chunkType === 16) {
        imageChunkTypes.push(16);
        indexed.set(input.subarray(offset, offset + width * height));
      }

      offset = chunkStart + chunkSize;
    }

    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let pixel = 0; pixel < width * height; pixel++) {
      const color = indexed[pixel] * 3;
      rgba[pixel * 4] = palette[color];
      rgba[pixel * 4 + 1] = palette[color + 1];
      rgba[pixel * 4 + 2] = palette[color + 2];
      rgba[pixel * 4 + 3] = 255;
    }
    frames.push(rgba);

    if (offset !== frameStart + frameSize) throw new Error('Frame size mismatch');
  }

  return { type, width, height, speed, paletteChunkType, imageChunkTypes, frames };
}
