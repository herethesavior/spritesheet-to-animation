import UPNG from 'upng-js';
import type { SpriteProject } from '../spritesheet/types';
import { zipFiles } from './zip';

export interface PixlyOptions {
  /** Base name for the .anim and its companion .png. */
  name?: string;
}

/**
 * Pixly `.anim`: an XML manifest plus a companion PNG sheet.
 *
 * Format quirks kept for compatibility with Pixly/LibreSprite:
 * - `totalCollumns` and `collumn` are spelled with a double L.
 * - The XML row order runs top-down while the PNG sheet is stored
 *   bottom-up, so frame rows are flipped when placed on the sheet.
 */
export function encodePixlyFiles(project: SpriteProject, options: PixlyOptions = {}) {
  if (project.frames.length === 0) throw new Error('No frames to encode.');
  const base = options.name ?? 'animation';
  const side = Math.ceil(Math.sqrt(project.frames.length));
  const sheetWidth = side * project.width;
  const sheetHeight = side * project.height;
  const sheet = new Uint8ClampedArray(sheetWidth * sheetHeight * 4);

  project.frames.forEach((frame, index) => {
    const col = index % side;
    const row = Math.floor(index / side);
    const destinationX = col * project.width;
    const destinationY = (side - row - 1) * project.height;

    for (let y = 0; y < project.height; y++) {
      const sourceStart = y * project.width * 4;
      const destinationStart = ((destinationY + y) * sheetWidth + destinationX) * 4;
      sheet.set(
        frame.data.subarray(sourceStart, sourceStart + project.width * 4),
        destinationStart,
      );
    }
  });

  const png = new Uint8Array(
    UPNG.encode(
      [sheet.buffer.slice(sheet.byteOffset, sheet.byteOffset + sheet.byteLength) as ArrayBuffer],
      sheetWidth,
      sheetHeight,
      0,
    ),
  );

  const lines = [
    '<PixlyAnimation version="1.5">',
    `\t<Info sheetWidth="${sheetWidth}" sheetHeight="${sheetHeight}" totalCollumns="${side}" totalRows="${side}" frameWidth="${project.width}" frameHeight="${project.height}" layerCount="1"/>`,
    `\t<Frames length="${project.frames.length}">`,
  ];

  project.frames.forEach((frame, index) => {
    const col = index % side;
    const row = Math.floor(index / side);
    lines.push(`\t\t<Frame duration="${Math.round(frame.durationMs)}" visible="true">`);
    lines.push(
      `\t\t\t<Region x="${col * project.width}" y="${row * project.height}" width="${project.width}" height="${project.height}"/>`,
    );
    lines.push(`\t\t\t<Index linear="${index}" collumn="${col}" row="${row}"/>`);
    lines.push('\t\t</Frame>');
  });

  lines.push('\t</Frames>', '</PixlyAnimation>', '');
  const xml = new TextEncoder().encode(lines.join('\n'));

  return zipFiles(
    [
      { name: `${base}.anim`, mimeType: 'application/xml', data: xml },
      { name: `${base}.png`, mimeType: 'image/png', data: png },
    ],
    { name: `${base}-pixly.zip` },
  );
}
