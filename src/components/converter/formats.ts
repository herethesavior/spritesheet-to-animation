import type { ExportFormat } from '../../lib/workers/protocol';

export interface FormatDefinition {
  id: ExportFormat;
  /** Name shown in the select. */
  label: string;
  /** Filename extension, for chips. */
  extension: string;
  group: 'Animation' | 'Frame images';
  /** One line under the select. */
  description: string;
  /** Primary button text. */
  buttonLabel: (frameCount: number) => string;
}

export const FORMATS: FormatDefinition[] = [
  {
    id: 'gif',
    label: 'Animated GIF',
    extension: 'gif',
    group: 'Animation',
    description: 'One looping animation. 256 colors, 1-bit transparency.',
    buttonLabel: () => 'Download GIF',
  },
  {
    id: 'png-frames',
    label: 'PNG frames (ZIP)',
    extension: 'png',
    group: 'Frame images',
    description: 'One lossless PNG per frame, packed into a ZIP.',
    buttonLabel: (count) => `Download ${count} PNG${count === 1 ? '' : 's'} (ZIP)`,
  },
];

export const DEFAULT_FORMAT: ExportFormat = 'gif';

export function getFormat(id: ExportFormat): FormatDefinition {
  const format = FORMATS.find((entry) => entry.id === id);
  if (!format) throw new Error(`Unknown format: ${id}`);
  return format;
}
