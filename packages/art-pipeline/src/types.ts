export type RGB = [number, number, number];

export interface PixelBuffer {
  width: number;
  height: number;
  /** Tightly packed RGBA8 pixels: length === width * height * 4 */
  data: Uint8ClampedArray;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RemoveBackgroundOptions {
  enabled: boolean;
  keyColor: RGB;
  /** Euclidean RGB distance threshold (0–255) */
  tolerance: number;
  /** Softly cleans translucent halo pixels around edges */
  defringe: boolean;
}

export interface SliceTransform {
  removeBg: RemoveBackgroundOptions;
  trimAlpha: boolean;
  /** Safe padding around trimmed content (0.0 – 0.35) */
  paddingRatio: number;
  targetWidth: number;
  targetHeight: number;
  alignment: 'center' | 'bottom-baseline';
  offsetX: number;
  offsetY: number;
  flipX: boolean;
  flipY: boolean;
  /** Degrees clockwise */
  rotationDeg: number;
  interpolation: 'bilinear' | 'nearest';
}

export interface SliceRegion {
  id: string;
  label: string;
  rect: Rect;
  colorTag: string;
  transform: SliceTransform;
}

export type MaskChannelMode = 'primary' | 'secondary' | 'clear';

export interface FilenameInference {
  baseName: string;
  direction?: 'south' | 'east' | 'north' | 'west';
  isMask: boolean;
  bodyType?: 'Male' | 'Female' | 'Thin' | 'Hulk' | 'Fat';
  stackSuffix?: 'a' | 'b' | 'c';
}
