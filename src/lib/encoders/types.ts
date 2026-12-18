/** One file ready to be downloaded (or packed into a ZIP). */
export interface EncodedFile {
  name: string;
  mimeType: string;
  data: Uint8Array;
}

/** Called by long-running encoders between frames. */
export type ProgressFn = (fraction: number, label?: string) => void;

export function assertFrames(frames: unknown[]): void {
  if (frames.length === 0) {
    throw new Error('No frames to encode. Check the grid and frame selection.');
  }
}
