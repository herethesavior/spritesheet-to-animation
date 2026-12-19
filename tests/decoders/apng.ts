/** Minimal APNG reader for tests: walks PNG chunks without trusting the encoder. */

export interface PngChunk {
  type: string;
  data: Uint8Array;
  crc: number;
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

export function parseApng(bytes: Uint8Array) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let index = 0; index < signature.length; index++) {
    if (bytes[index] !== signature[index]) throw new Error('Not a PNG file.');
  }

  const chunks: PngChunk[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readUint32(bytes, offset);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    chunks.push({
      type,
      data: bytes.subarray(offset + 8, offset + 8 + length),
      crc: readUint32(bytes, offset + 8 + length),
    });
    offset += 12 + length;
    if (type === 'IEND') break;
  }

  const ihdr = chunks.find((chunk) => chunk.type === 'IHDR');
  if (!ihdr) throw new Error('Missing IHDR.');
  const animation = chunks.find((chunk) => chunk.type === 'acTL');

  return {
    width: readUint32(ihdr.data, 0),
    height: readUint32(ihdr.data, 4),
    chunks,
    animation: animation
      ? {
          frameCount: readUint32(animation.data, 0),
          playCount: readUint32(animation.data, 4),
        }
      : null,
    frameControls: chunks
      .filter((chunk) => chunk.type === 'fcTL')
      .map((chunk) => ({
        width: readUint32(chunk.data, 4),
        height: readUint32(chunk.data, 8),
        delayNumerator: readUint16(chunk.data, 20),
        delayDenominator: readUint16(chunk.data, 22),
        dispose: chunk.data[24],
        blend: chunk.data[25],
      })),
    sequence: chunks
      .filter((chunk) => chunk.type === 'fcTL' || chunk.type === 'fdAT')
      .map((chunk) => readUint32(chunk.data, 0)),
  };
}
