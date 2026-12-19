import type { ExportFormat } from '../../lib/workers/protocol';

export interface FormatDefinition {
  id: ExportFormat;
  /** Name shown in the select. */
  label: string;
  /** Filename extension, for chips and the select. */
  extension: string;
  group: 'Animated images' | 'Animation projects' | 'Frame images';
  /** One line under the select. */
  description: string;
  /** Primary button text. */
  buttonLabel: (frameCount: number) => string;
  /** The format drops alpha and needs a background color. */
  needsBackground?: boolean;
  /** The format supports a quality setting. */
  hasQuality?: boolean;
  /** The format stores a loop count. */
  hasLoop?: boolean;
  /** The format can mirror the sequence (forward then backward). */
  hasPingPong?: boolean;
}

export const FORMATS: FormatDefinition[] = [
  {
    id: 'gif',
    label: 'Animated GIF',
    extension: 'gif',
    group: 'Animated images',
    description: 'One looping animation. 256 colors, 1-bit transparency.',
    buttonLabel: () => 'Download GIF',
    hasLoop: true,
    hasPingPong: true,
  },
  {
    id: 'apng',
    label: 'Animated PNG (APNG)',
    extension: 'png',
    group: 'Animated images',
    description:
      'One animated PNG. Lossless with full alpha; the first frame works as a still PNG.',
    buttonLabel: () => 'Download APNG',
    hasLoop: true,
    hasPingPong: true,
  },
  {
    id: 'webp-animated',
    label: 'Animated WebP',
    extension: 'webp',
    group: 'Animated images',
    description: 'One animated WebP with full alpha, usually far smaller than GIF.',
    buttonLabel: () => 'Download animated WebP',
    hasQuality: true,
    hasLoop: true,
    hasPingPong: true,
  },
  {
    id: 'aseprite',
    label: 'Aseprite project',
    extension: 'aseprite',
    group: 'Animation projects',
    description: 'Editable project: one layer, one frame per cell, grid and tags preserved.',
    buttonLabel: () => 'Download .aseprite',
  },
  {
    id: 'flic',
    label: 'FLIC animation',
    extension: 'flc',
    group: 'Animation projects',
    description: '8-bit indexed animation for retro players. FLC is general; FLI is 320x200.',
    buttonLabel: () => 'Download FLIC',
    needsBackground: true,
  },
  {
    id: 'pixly',
    label: 'Pixly animation',
    extension: 'anim',
    group: 'Animation projects',
    description: 'XML manifest plus a PNG sheet, zipped. Best-effort for the Android app.',
    buttonLabel: () => 'Download .anim (ZIP)',
  },
  {
    id: 'png-frames',
    label: 'PNG frames',
    extension: 'png',
    group: 'Frame images',
    description: 'Lossless frame sequence, packed into a ZIP.',
    buttonLabel: (count) => `Download ${count} PNG${count === 1 ? '' : 's'} (ZIP)`,
  },
  {
    id: 'webp-frames',
    label: 'WebP frames',
    extension: 'webp',
    group: 'Frame images',
    description: 'Modern compression with alpha, one file per frame.',
    buttonLabel: (count) => `Download ${count} WebP${count === 1 ? '' : 's'} (ZIP)`,
    hasQuality: true,
  },
  {
    id: 'jpeg-frames',
    label: 'JPEG frames',
    extension: 'jpg',
    group: 'Frame images',
    description: 'Small opaque files. Transparency becomes the background color.',
    buttonLabel: (count) => `Download ${count} JPG${count === 1 ? '' : 's'} (ZIP)`,
    hasQuality: true,
    needsBackground: true,
  },
  {
    id: 'bmp-frames',
    label: 'BMP frames',
    extension: 'bmp',
    group: 'Frame images',
    description: 'Uncompressed bitmap, one per frame.',
    buttonLabel: (count) => `Download ${count} BMP${count === 1 ? '' : 's'} (ZIP)`,
  },
  {
    id: 'tga-frames',
    label: 'TGA frames',
    extension: 'tga',
    group: 'Frame images',
    description: '32-bit Targa, popular in game pipelines.',
    buttonLabel: (count) => `Download ${count} TGA${count === 1 ? '' : 's'} (ZIP)`,
  },
  {
    id: 'qoi-frames',
    label: 'QOI frames',
    extension: 'qoi',
    group: 'Frame images',
    description: 'Lossless and fast, one file per frame.',
    buttonLabel: (count) => `Download ${count} QOI${count === 1 ? '' : 's'} (ZIP)`,
  },
  {
    id: 'pcx-frames',
    label: 'PCX frames',
    extension: 'pcx',
    group: 'Frame images',
    description: '8-bit indexed PCX. Transparency becomes the background color.',
    buttonLabel: (count) => `Download ${count} PCX${count === 1 ? '' : 's'} (ZIP)`,
    needsBackground: true,
  },
  {
    id: 'ico',
    label: 'ICO icon',
    extension: 'ico',
    group: 'Frame images',
    description: 'Multi-size Windows icon (16-256px) for each frame.',
    buttonLabel: (count) => (count === 1 ? 'Download .ico' : `Download ${count} ICOs (ZIP)`),
  },
];

export const DEFAULT_FORMAT: ExportFormat = 'gif';

export function getFormat(id: ExportFormat): FormatDefinition {
  const format = FORMATS.find((entry) => entry.id === id);
  if (!format) throw new Error(`Unknown format: ${id}`);
  return format;
}
