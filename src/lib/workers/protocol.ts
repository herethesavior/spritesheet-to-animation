import type { SpriteProject } from '../spritesheet/types';

/** Every output the worker can produce. */
export type ExportFormat =
  | 'gif'
  | 'apng'
  | 'webp-animated'
  | 'aseprite'
  | 'flic'
  | 'pixly'
  | 'png-frames'
  | 'webp-frames'
  | 'jpeg-frames'
  | 'bmp-frames'
  | 'tga-frames'
  | 'qoi-frames'
  | 'pcx-frames'
  | 'ico';

export interface EncodeOptions {
  /** Integer nearest-neighbor scale. */
  scale: number;
  /** Loop flag for animated GIF, APNG, and WebP. */
  loop: boolean;
  /** 0-1, for JPEG and lossy WebP. */
  quality: number;
  /** For formats without alpha (JPEG, PCX, FLIC). */
  background: [number, number, number];
  /** FLIC variant: general FLC or classic 320x200 FLI. */
  flicVariant: 'flc' | 'fli';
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
