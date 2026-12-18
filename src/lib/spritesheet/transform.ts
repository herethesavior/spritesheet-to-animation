import type { Frame } from '../spritesheet/types';

/** Nearest-neighbor resize, keeping pixel art crisp. */
export function resizeFrame(frame: Frame, width: number, height: number): Frame {
  const targetWidth = Math.max(1, Math.floor(width));
  const targetHeight = Math.max(1, Math.floor(height));
  if (targetWidth === frame.width && targetHeight === frame.height) return frame;

  const data = new Uint8ClampedArray(targetWidth * targetHeight * 4);
  for (let y = 0; y < targetHeight; y++) {
    const sourceY = Math.min(
      frame.height - 1,
      Math.floor(((y + 0.5) * frame.height) / targetHeight),
    );
    for (let x = 0; x < targetWidth; x++) {
      const sourceX = Math.min(
        frame.width - 1,
        Math.floor(((x + 0.5) * frame.width) / targetWidth),
      );
      const source = (sourceY * frame.width + sourceX) * 4;
      const destination = (y * targetWidth + x) * 4;
      data[destination] = frame.data[source];
      data[destination + 1] = frame.data[source + 1];
      data[destination + 2] = frame.data[source + 2];
      data[destination + 3] = frame.data[source + 3];
    }
  }

  return { ...frame, width: targetWidth, height: targetHeight, data };
}

/** Integer nearest-neighbor scale. */
export function scaleFrame(frame: Frame, scale: number): Frame {
  const factor = Math.max(1, Math.floor(scale));
  return resizeFrame(frame, frame.width * factor, frame.height * factor);
}

/** Composite an RGBA frame over an opaque background. */
export function flattenFrame(
  frame: Frame,
  background: [number, number, number],
): Frame {
  const data = new Uint8ClampedArray(frame.data.length);
  for (let offset = 0; offset < frame.data.length; offset += 4) {
    const alpha = frame.data[offset + 3] / 255;
    data[offset] = Math.round(frame.data[offset] * alpha + background[0] * (1 - alpha));
    data[offset + 1] = Math.round(frame.data[offset + 1] * alpha + background[1] * (1 - alpha));
    data[offset + 2] = Math.round(frame.data[offset + 2] * alpha + background[2] * (1 - alpha));
    data[offset + 3] = 255;
  }
  return { ...frame, data };
}
