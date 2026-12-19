/** Minimal animated WebP reader for tests: walks the RIFF container itself. */

export interface WebpChunk {
  type: string;
  data: Uint8Array;
}

function ascii(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

export function parseAnimatedWebp(bytes: Uint8Array) {
  if (ascii(bytes, 0) !== 'RIFF' || ascii(bytes, 8) !== 'WEBP') {
    throw new Error('Not a WebP file.');
  }

  const chunks: WebpChunk[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset);
    const size = readUint32LE(bytes, offset + 4);
    if (offset + 8 + size > bytes.length) throw new Error('Truncated chunk.');
    chunks.push({ type, data: bytes.subarray(offset + 8, offset + 8 + size) });
    offset += 8 + size + (size % 2);
  }

  const vp8x = chunks.find((chunk) => chunk.type === 'VP8X');
  const anim = chunks.find((chunk) => chunk.type === 'ANIM');

  const frames = chunks
    .filter((chunk) => chunk.type === 'ANMF')
    .map((chunk) => {
      const subchunks: string[] = [];
      let inner = 16;
      while (inner + 8 <= chunk.data.length) {
        const type = ascii(chunk.data, inner);
        const size = readUint32LE(chunk.data, inner + 4);
        subchunks.push(type);
        inner += 8 + size + (size % 2);
      }
      return {
        x: readUint24LE(chunk.data, 0) * 2,
        y: readUint24LE(chunk.data, 3) * 2,
        width: readUint24LE(chunk.data, 6) + 1,
        height: readUint24LE(chunk.data, 9) + 1,
        durationMs: readUint24LE(chunk.data, 12),
        blend: (chunk.data[15] >> 1) & 1,
        dispose: chunk.data[15] & 1,
        subchunks,
      };
    });

  return {
    riffSize: readUint32LE(bytes, 4),
    fileSize: bytes.length,
    animation: vp8x ? (vp8x.data[0] & 0x02) !== 0 : false,
    alpha: vp8x ? (vp8x.data[0] & 0x10) !== 0 : false,
    canvasWidth: vp8x ? readUint24LE(vp8x.data, 4) + 1 : 0,
    canvasHeight: vp8x ? readUint24LE(vp8x.data, 7) + 1 : 0,
    loopCount: anim ? anim.data[4] | (anim.data[5] << 8) : null,
    frames,
  };
}
