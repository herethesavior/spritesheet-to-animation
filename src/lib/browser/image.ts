import type { RgbaImage } from '../spritesheet/types';
import { readImageSize } from './image-header';

export const MAX_SHEET_DIMENSION = 8192;
/**
 * Bounded so the sheet, its sliced frames, and the worker's copy fit
 * comfortably in memory on an ordinary device.
 */
export const MAX_SHEET_PIXELS = 16_000_000;

const SUPPORTED = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;

function isImage(file: File): boolean {
  return file.type.startsWith('image/') || SUPPORTED.test(file.name);
}

/** Reject images that could exhaust memory once their dimensions are known. */
export function validateSheetSize(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error('That image has no pixels.');
  }
  if (width > MAX_SHEET_DIMENSION || height > MAX_SHEET_DIMENSION) {
    throw new Error(
      `That sheet is ${width}x${height}. The limit is ${MAX_SHEET_DIMENSION}px on a side.`,
    );
  }
  if (width * height > MAX_SHEET_PIXELS) {
    throw new Error(
      `That sheet is ${((width * height) / 1_000_000).toFixed(1)} megapixels. The limit is ${
        MAX_SHEET_PIXELS / 1_000_000
      } megapixels so it stays stable in a browser tab.`,
    );
  }
}

/**
 * Decode an uploaded image into RGBA pixels.
 *
 * Everything happens locally; the file never leaves the browser.
 */
export async function loadSheetFile(file: File): Promise<RgbaImage> {
  if (!isImage(file)) {
    throw new Error('That file is not an image. Use PNG, JPG, WebP, GIF, BMP, or AVIF.');
  }

  // Reject implausible dimensions from the header before the browser decodes
  // the whole file. Formats we cannot parse still get checked after decoding.
  const header = new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer());
  const declared = readImageSize(header);
  if (declared) validateSheetSize(declared.width, declared.height);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Could not read that image. Try PNG, JPG, WebP, GIF, BMP, or AVIF.');
  }

  try {
    const { width, height } = bitmap;
    validateSheetSize(width, height);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is not available in this browser.');

    context.imageSmoothingEnabled = false;
    context.drawImage(bitmap, 0, 0);
    const image = context.getImageData(0, 0, width, height);

    return { width, height, data: image.data };
  } finally {
    bitmap.close();
  }
}
