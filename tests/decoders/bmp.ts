export interface DecodedImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Minimal spec-based BMP reader for the uncompressed files we write. */
export function decodeBmp(input: Uint8Array): DecodedImage & { bitsPerPixel: number } {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (view.getUint16(0, true) !== 0x4d42) throw new Error('Bad BMP magic');

  const pixelOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const height = view.getInt32(22, true);
  const bitsPerPixel = view.getUint16(28, true);
  const compression = view.getUint32(30, true);
  if (compression !== 0) throw new Error('Expected BI_RGB');

  const bytesPerPixel = bitsPerPixel / 8;
  const rowSize = Math.ceil((width * bytesPerPixel) / 4) * 4;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const sourceY = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const source = pixelOffset + sourceY * rowSize + x * bytesPerPixel;
      const destination = (y * width + x) * 4;
      data[destination] = input[source + 2];
      data[destination + 1] = input[source + 1];
      data[destination + 2] = input[source];
      data[destination + 3] = bytesPerPixel === 4 ? input[source + 3] : 255;
    }
  }

  return { width, height, data, bitsPerPixel };
}
