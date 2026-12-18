/** Shared sprite/animation model used by every encoder. */

/** A decoded RGBA image, such as a canvas ImageData. */
export interface RgbaImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, row-major. */
  data: Uint8ClampedArray;
}

/** One extracted animation frame. */
export interface Frame {
  /** Position in the exported sequence (0-based, after any skipping). */
  index: number;
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, row-major. */
  data: Uint8ClampedArray;
  durationMs: number;
}

export type TagDirection = 'forward' | 'reverse' | 'pingpong' | 'pingpong-reverse';

/** An Aseprite-style animation tag. */
export interface AnimationTag {
  name: string;
  from: number;
  to: number;
  direction: TagDirection;
}

/** A normalized animation ready for any encoder. */
export interface SpriteProject {
  /** Frame width in pixels. */
  width: number;
  /** Frame height in pixels. */
  height: number;
  frames: Frame[];
  tags: AnimationTag[];
}

export type FrameOrder = 'row-major' | 'column-major';

/** How to cut a sheet into frames. */
export interface GridSettings {
  columns: number;
  rows: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  /** Horizontal gap between cells. */
  spacingX: number;
  /** Vertical gap between cells. */
  spacingY: number;
  order: FrameOrder;
  /** Drop cells whose pixels are all fully transparent. */
  skipEmpty: boolean;
  /** Keep only the first N cells. `null` keeps every cell. */
  frameCount: number | null;
}

export const DEFAULT_GRID: GridSettings = {
  columns: 4,
  rows: 4,
  marginTop: 0,
  marginRight: 0,
  marginBottom: 0,
  marginLeft: 0,
  spacingX: 0,
  spacingY: 0,
  order: 'row-major',
  skipEmpty: false,
  frameCount: null,
};
