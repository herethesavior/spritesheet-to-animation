import { flattenFrame } from '../spritesheet/transform';
import type { Frame } from '../spritesheet/types';
import type { EncodedFile } from './types';

export type CanvasMime = 'image/jpeg' | 'image/webp';

export interface CanvasEncodeOptions {
  name?: string;
  /** 0-1, used by JPEG and lossy WebP. */
  quality?: number;
  /** JPEG has no alpha; transparent pixels become this color. */
  background?: [number, number, number];
}

/**
 * Encode through the browser's own codec (OffscreenCanvas).
 *
 * This keeps JPEG and WebP dependency-free and runs in a worker. The
 * trade-off is that these formats are covered by browser tests rather
 * than Node unit tests.
 */
export async function encodeWithCanvas(
  frame: Frame,
  mimeType: CanvasMime,
  options: CanvasEncodeOptions = {},
): Promise<EncodedFile> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('This browser cannot encode that format.');
  }

  const canvas = new OffscreenCanvas(frame.width, frame.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable in this browser.');

  const prepared =
    mimeType === 'image/jpeg' ? flattenFrame(frame, options.background ?? [255, 255, 255]) : frame;

  context.putImageData(
    new ImageData(
      new Uint8ClampedArray(prepared.data),
      prepared.width,
      prepared.height,
    ),
    0,
    0,
  );

  const blob = await canvas.convertToBlob({
    type: mimeType,
    quality: options.quality ?? 0.9,
  });

  if (blob.type !== mimeType) {
    throw new Error(`This browser cannot encode ${mimeType}.`);
  }

  const extension = mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  return {
    name:
      options.name ?? `frame_${String(frame.index).padStart(3, '0')}.${extension}`,
    mimeType,
    data: new Uint8Array(await blob.arrayBuffer()),
  };
}
