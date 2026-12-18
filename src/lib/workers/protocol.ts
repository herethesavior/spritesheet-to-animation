import type { SpriteProject } from '../spritesheet/types';

/** Formats the worker can currently produce. */
export type ExportFormat = 'gif' | 'png-frames';

export interface EncodeOptions {
  /** Integer nearest-neighbor scale. */
  scale: number;
  /** GIF loop flag. */
  loop: boolean;
}

export interface EncodeRequest {
  id: number;
  format: ExportFormat;
  project: SpriteProject;
  options: EncodeOptions;
}

export interface EncodeProgress {
  id: number;
  kind: 'progress';
  progress: number;
  label?: string;
}

export interface EncodeDone {
  id: number;
  kind: 'done';
  name: string;
  mimeType: string;
  data: ArrayBuffer;
}

export interface EncodeError {
  id: number;
  kind: 'error';
  message: string;
}

export type EncodeResponse = EncodeProgress | EncodeDone | EncodeError;
