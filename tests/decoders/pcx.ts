export interface DecodedPcx {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  palette: [number, number, number][];
  indexed: Uint8Array;
}

/** Minimal spec-based PCX reader for our 8-bit, single-plane files. */
export function decodePcx(input: Uint8Array): DecodedPcx {
  if (input[0] !== 0x0a) throw new Error('Bad PCX manufacturer');
  if (input[2] !== 1) throw new Error('Expected RLE encoding');
  if (input[3] !== 8) throw new Error('Expected 8 bits per pixel');
  if (input[65] !== 1) throw new Error('Expected one plane');

  const width = (input[8] | (input[9] << 8)) + 1;
  const height = (input[10] | (input[11] << 8)) + 1;
  const bytesPerLine = input[66] | (input[67] << 8);

  let offset = 128;
  const indexed = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(bytesPerLine);
    let x = 0;
    while (x < bytesPerLine) {
      const value = input[offset++];
      if ((value & 0xc0) === 0xc0) {
        const run = value & 0x3f;
        const repeated = input[offset++];
        for (let count = 0; count < run && x < bytesPerLine; count++) row[x++] = repeated;
      } else {
        row[x++] = value;
      }
    }
    indexed.set(row.subarray(0, width), y * width);
  }

  if (input[offset] !== 0x0c) throw new Error('Missing PCX palette marker');
  offset++;
  const palette: [number, number, number][] = [];
  for (let index = 0; index < 256; index++) {
    palette.push([input[offset++], input[offset++], input[offset++]]);
  }

  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < indexed.length; index++) {
    const [r, g, b] = palette[indexed[index]];
    data[index * 4] = r;
    data[index * 4 + 1] = g;
    data[index * 4 + 2] = b;
    data[index * 4 + 3] = 255;
  }

  return { width, height, data, palette, indexed };
}
