import { cloneBuffer, createBlankBuffer, resizeBuffer } from './transform.js';
import type { MaskChannelMode, PixelBuffer, RGB } from './types.js';

/**
 * Simulates RimWorld's CutoutComplex shader:
 * - Black (0,0,0) in mask -> uncolored original base RGB
 * - Red channel (R)       -> tinted by primary `colorOne`
 * - Green channel (G)     -> tinted by secondary `colorTwo`
 * Formula: outRGB = baseRGB * ((1 - r - g) * 1 + r * C1 + g * C2)
 */
export function applyCutoutComplexShader(
  base: PixelBuffer,
  mask: PixelBuffer | null,
  colorOne: RGB,
  colorTwo: RGB,
): PixelBuffer {
  const out = cloneBuffer(base);
  const alignedMask =
    mask && (mask.width !== base.width || mask.height !== base.height)
      ? resizeBuffer(mask, base.width, base.height, 'bilinear')
      : mask;

  const c1r = colorOne[0] / 255;
  const c1g = colorOne[1] / 255;
  const c1b = colorOne[2] / 255;
  const c2r = colorTwo[0] / 255;
  const c2g = colorTwo[1] / 255;
  const c2b = colorTwo[2] / 255;

  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3]! === 0) continue;

    if (!alignedMask) {
      // Standard Cutout uniform tint when no mask is provided
      out.data[i] = Math.round(out.data[i]! * c1r);
      out.data[i + 1] = Math.round(out.data[i + 1]! * c1g);
      out.data[i + 2] = Math.round(out.data[i + 2]! * c1b);
      continue;
    }

    const rWeight = alignedMask.data[i]! / 255;
    const gWeight = alignedMask.data[i + 1]! / 255;
    const unmasked = Math.max(0, 1 - rWeight - gWeight);

    const tintR = unmasked + rWeight * c1r + gWeight * c2r;
    const tintG = unmasked + rWeight * c1g + gWeight * c2g;
    const tintB = unmasked + rWeight * c1b + gWeight * c2b;

    out.data[i] = Math.min(255, Math.round(out.data[i]! * tintR));
    out.data[i + 1] = Math.min(255, Math.round(out.data[i + 1]! * tintG));
    out.data[i + 2] = Math.min(255, Math.round(out.data[i + 2]! * tintB));
  }

  return out;
}

/**
 * Generates or updates a CutoutComplex mask by selecting pixels close to `targetRgb` (Magic Wand).
 */
export function applyColorRangeToMask(
  base: PixelBuffer,
  opts: {
    targetRgb: RGB;
    tolerance: number;
    mode: MaskChannelMode;
    existingMask?: PixelBuffer | null;
  },
): PixelBuffer {
  const mask =
    opts.existingMask &&
    opts.existingMask.width === base.width &&
    opts.existingMask.height === base.height
      ? cloneBuffer(opts.existingMask)
      : createEmptyMaskForBase(base);

  const tolSq = opts.tolerance * opts.tolerance;
  const [tr, tg, tb] = opts.targetRgb;

  for (let i = 0; i < base.data.length; i += 4) {
    const a = base.data[i + 3]!;
    if (a < 16) continue;
    const dr = base.data[i]! - tr;
    const dg = base.data[i + 1]! - tg;
    const db = base.data[i + 2]! - tb;
    if (dr * dr + dg * dg + db * db <= tolSq) {
      setMaskPixel(mask.data, i, opts.mode, a);
    }
  }

  return mask;
}

export function createEmptyMaskForBase(base: PixelBuffer): PixelBuffer {
  const out = createBlankBuffer(base.width, base.height);
  for (let i = 0; i < base.data.length; i += 4) {
    out.data[i] = 0;
    out.data[i + 1] = 0;
    out.data[i + 2] = 0;
    out.data[i + 3] = base.data[i + 3]!;
  }
  return out;
}

function setMaskPixel(data: Uint8ClampedArray, i: number, mode: MaskChannelMode, alpha: number): void {
  if (mode === 'primary') {
    data[i] = 255;
    data[i + 1] = 0;
    data[i + 2] = 0;
  } else if (mode === 'secondary') {
    data[i] = 0;
    data[i + 1] = 255;
    data[i + 2] = 0;
  } else {
    data[i] = 0;
    data[i + 1] = 0;
    data[i + 2] = 0;
  }
  data[i + 3] = alpha;
}

/**
 * Interactive brush helper for painting R (primary), G (secondary), or Black (unmasked) regions.
 * Clipped automatically to the base texture's opaque silhouette.
 */
export function paintMaskBrush(
  mask: PixelBuffer,
  base: PixelBuffer,
  cx: number,
  cy: number,
  radius: number,
  mode: MaskChannelMode,
): PixelBuffer {
  const out = cloneBuffer(mask);
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(out.width - 1, Math.ceil(cx + radius));
  const y1 = Math.min(out.height - 1, Math.ceil(cy + radius));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r2) continue;
      const idx = (y * out.width + x) * 4;
      const alpha = base.data[idx + 3]!;
      if (alpha < 16) continue;
      setMaskPixel(out.data, idx, mode, alpha);
    }
  }
  return out;
}

/**
 * Converts masked regions of the base sprite into bright neutral grayscale so
 * RimWorld's multiplicative CutoutComplex tinting produces crisp, accurate colors.
 */
export function desaturateMaskedBase(base: PixelBuffer, mask: PixelBuffer): PixelBuffer {
  const out = cloneBuffer(base);
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3]! === 0) continue;
    const weight = Math.min(1, (mask.data[i]! + mask.data[i + 1]!) / 255);
    if (weight <= 0.05) continue;
    const lum = Math.round(0.299 * out.data[i]! + 0.587 * out.data[i + 1]! + 0.114 * out.data[i + 2]!);
    // Lift midtones gently for crisp game tinting
    const lifted = Math.min(245, Math.round(lum * 0.85 + 38));
    out.data[i] = Math.round(out.data[i]! * (1 - weight) + lifted * weight);
    out.data[i + 1] = Math.round(out.data[i + 1]! * (1 - weight) + lifted * weight);
    out.data[i + 2] = Math.round(out.data[i + 2]! * (1 - weight) + lifted * weight);
  }
  return out;
}
