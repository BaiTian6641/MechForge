import type { PixelBuffer, RGB, Rect, SliceRegion, SliceTransform } from './types.js';

export function createBlankBuffer(width: number, height: number): PixelBuffer {
  return {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  };
}

export function cloneBuffer(buf: PixelBuffer): PixelBuffer {
  return {
    width: buf.width,
    height: buf.height,
    data: new Uint8ClampedArray(buf.data),
  };
}

export function cropBuffer(src: PixelBuffer, rect: Rect): PixelBuffer {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(rect.x)));
  const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(rect.y)));
  const w = Math.max(1, Math.min(src.width - x0, Math.round(rect.width)));
  const h = Math.max(1, Math.min(src.height - y0, Math.round(rect.height)));

  const out = createBlankBuffer(w, h);
  for (let y = 0; y < h; y++) {
    const srcStart = ((y0 + y) * src.width + x0) * 4;
    const dstStart = y * w * 4;
    out.data.set(src.data.subarray(srcStart, srcStart + w * 4), dstStart);
  }
  return out;
}

export function removeSolidBackground(
  buf: PixelBuffer,
  keyColor: RGB,
  tolerance: number,
  defringe: boolean,
): PixelBuffer {
  const out = cloneBuffer(buf);
  const tolSq = tolerance * tolerance;
  const softTol = tolerance * 1.45;
  const softTolSq = softTol * softTol;
  const [kr, kg, kb] = keyColor;

  for (let i = 0; i < out.data.length; i += 4) {
    const a = out.data[i + 3]!;
    if (a === 0) continue;
    const dr = out.data[i]! - kr;
    const dg = out.data[i + 1]! - kg;
    const db = out.data[i + 2]! - kb;
    const distSq = dr * dr + dg * dg + db * db;
    if (distSq <= tolSq) {
      out.data[i + 3] = 0;
    } else if (defringe && distSq < softTolSq) {
      const dist = Math.sqrt(distSq);
      const factor = (dist - tolerance) / Math.max(1, softTol - tolerance);
      out.data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
    }
  }
  return out;
}

export function computeAlphaBounds(buf: PixelBuffer, alphaThreshold = 8): Rect | null {
  let minX = buf.width;
  let minY = buf.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < buf.height; y++) {
    const row = y * buf.width * 4;
    for (let x = 0; x < buf.width; x++) {
      if (buf.data[row + x * 4 + 3]! > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export function flipHorizontal(buf: PixelBuffer): PixelBuffer {
  const out = createBlankBuffer(buf.width, buf.height);
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const srcIdx = (y * buf.width + x) * 4;
      const dstIdx = (y * buf.width + (buf.width - 1 - x)) * 4;
      out.data[dstIdx] = buf.data[srcIdx]!;
      out.data[dstIdx + 1] = buf.data[srcIdx + 1]!;
      out.data[dstIdx + 2] = buf.data[srcIdx + 2]!;
      out.data[dstIdx + 3] = buf.data[srcIdx + 3]!;
    }
  }
  return out;
}

export function flipVertical(buf: PixelBuffer): PixelBuffer {
  const out = createBlankBuffer(buf.width, buf.height);
  for (let y = 0; y < buf.height; y++) {
    const srcStart = y * buf.width * 4;
    const dstStart = (buf.height - 1 - y) * buf.width * 4;
    out.data.set(buf.data.subarray(srcStart, srcStart + buf.width * 4), dstStart);
  }
  return out;
}

function samplePixelBilinear(buf: PixelBuffer, fx: number, fy: number): [number, number, number, number] {
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(buf.width - 1, Math.max(0, x0 + 1));
  const y1 = Math.min(buf.height - 1, Math.max(0, y0 + 1));
  const cx0 = Math.min(buf.width - 1, Math.max(0, x0));
  const cy0 = Math.min(buf.height - 1, Math.max(0, y0));
  const dx = fx - x0;
  const dy = fy - y0;

  const i00 = (cy0 * buf.width + cx0) * 4;
  const i10 = (cy0 * buf.width + x1) * 4;
  const i01 = (y1 * buf.width + cx0) * 4;
  const i11 = (y1 * buf.width + x1) * 4;

  const w00 = (1 - dx) * (1 - dy);
  const w10 = dx * (1 - dy);
  const w01 = (1 - dx) * dy;
  const w11 = dx * dy;

  // Premultiplied-alpha interpolation avoids dark fringe artifacts around transparent borders
  const a00 = buf.data[i00 + 3]! / 255;
  const a10 = buf.data[i10 + 3]! / 255;
  const a01 = buf.data[i01 + 3]! / 255;
  const a11 = buf.data[i11 + 3]! / 255;
  const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
  if (a <= 0.0001) return [0, 0, 0, 0];

  const r =
    (buf.data[i00]! * a00 * w00 +
      buf.data[i10]! * a10 * w10 +
      buf.data[i01]! * a01 * w01 +
      buf.data[i11]! * a11 * w11) /
    a;
  const g =
    (buf.data[i00 + 1]! * a00 * w00 +
      buf.data[i10 + 1]! * a10 * w10 +
      buf.data[i01 + 1]! * a01 * w01 +
      buf.data[i11 + 1]! * a11 * w11) /
    a;
  const b =
    (buf.data[i00 + 2]! * a00 * w00 +
      buf.data[i10 + 2]! * a10 * w10 +
      buf.data[i01 + 2]! * a01 * w01 +
      buf.data[i11 + 2]! * a11 * w11) /
    a;

  return [Math.round(r), Math.round(g), Math.round(b), Math.round(a * 255)];
}

export function rotateBuffer(
  buf: PixelBuffer,
  degrees: number,
  interpolation: 'bilinear' | 'nearest' = 'bilinear',
): PixelBuffer {
  const norm = ((degrees % 360) + 360) % 360;
  if (norm === 0) return buf;

  if (norm === 90 || norm === 180 || norm === 270) {
    const outW = norm === 180 ? buf.width : buf.height;
    const outH = norm === 180 ? buf.height : buf.width;
    const out = createBlankBuffer(outW, outH);
    for (let y = 0; y < buf.height; y++) {
      for (let x = 0; x < buf.width; x++) {
        let nx = x;
        let ny = y;
        if (norm === 90) {
          nx = buf.height - 1 - y;
          ny = x;
        } else if (norm === 180) {
          nx = buf.width - 1 - x;
          ny = buf.height - 1 - y;
        } else {
          nx = y;
          ny = buf.width - 1 - x;
        }
        const s = (y * buf.width + x) * 4;
        const d = (ny * outW + nx) * 4;
        out.data[d] = buf.data[s]!;
        out.data[d + 1] = buf.data[s + 1]!;
        out.data[d + 2] = buf.data[s + 2]!;
        out.data[d + 3] = buf.data[s + 3]!;
      }
    }
    return out;
  }

  const rad = (norm * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const outW = Math.ceil(Math.abs(buf.width * cos) + Math.abs(buf.height * sin));
  const outH = Math.ceil(Math.abs(buf.width * sin) + Math.abs(buf.height * cos));
  const out = createBlankBuffer(outW, outH);
  const cxSrc = (buf.width - 1) / 2;
  const cySrc = (buf.height - 1) / 2;
  const cxDst = (outW - 1) / 2;
  const cyDst = (outH - 1) / 2;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const dx = x - cxDst;
      const dy = y - cyDst;
      const sx = dx * cos + dy * sin + cxSrc;
      const sy = -dx * sin + dy * cos + cySrc;
      if (sx < 0 || sy < 0 || sx >= buf.width - 0.001 || sy >= buf.height - 0.001) continue;
      const d = (y * outW + x) * 4;
      if (interpolation === 'nearest') {
        const s = (Math.round(sy) * buf.width + Math.round(sx)) * 4;
        out.data[d] = buf.data[s]!;
        out.data[d + 1] = buf.data[s + 1]!;
        out.data[d + 2] = buf.data[s + 2]!;
        out.data[d + 3] = buf.data[s + 3]!;
      } else {
        const [r, g, b, a] = samplePixelBilinear(buf, sx, sy);
        out.data[d] = r;
        out.data[d + 1] = g;
        out.data[d + 2] = b;
        out.data[d + 3] = a;
      }
    }
  }
  return out;
}

export function resizeBuffer(
  buf: PixelBuffer,
  targetW: number,
  targetH: number,
  interpolation: 'bilinear' | 'nearest' = 'bilinear',
): PixelBuffer {
  const w = Math.max(1, Math.round(targetW));
  const h = Math.max(1, Math.round(targetH));
  if (w === buf.width && h === buf.height) return cloneBuffer(buf);

  const out = createBlankBuffer(w, h);
  const scaleX = buf.width / w;
  const scaleY = buf.height / h;

  for (let y = 0; y < h; y++) {
    const sy = (y + 0.5) * scaleY - 0.5;
    for (let x = 0; x < w; x++) {
      const sx = (x + 0.5) * scaleX - 0.5;
      const d = (y * w + x) * 4;
      if (interpolation === 'nearest') {
        const ix = Math.min(buf.width - 1, Math.max(0, Math.round(sx)));
        const iy = Math.min(buf.height - 1, Math.max(0, Math.round(sy)));
        const s = (iy * buf.width + ix) * 4;
        out.data[d] = buf.data[s]!;
        out.data[d + 1] = buf.data[s + 1]!;
        out.data[d + 2] = buf.data[s + 2]!;
        out.data[d + 3] = buf.data[s + 3]!;
      } else {
        const [r, g, b, a] = samplePixelBilinear(buf, Math.max(0, sx), Math.max(0, sy));
        out.data[d] = r;
        out.data[d + 1] = g;
        out.data[d + 2] = b;
        out.data[d + 3] = a;
      }
    }
  }
  return out;
}

export function compositeOntoCanvas(
  canvas: PixelBuffer,
  sprite: PixelBuffer,
  dx: number,
  dy: number,
): PixelBuffer {
  const startX = Math.round(dx);
  const startY = Math.round(dy);

  for (let y = 0; y < sprite.height; y++) {
    const ty = startY + y;
    if (ty < 0 || ty >= canvas.height) continue;
    for (let x = 0; x < sprite.width; x++) {
      const tx = startX + x;
      if (tx < 0 || tx >= canvas.width) continue;
      const s = (y * sprite.width + x) * 4;
      const sa = sprite.data[s + 3]! / 255;
      if (sa <= 0) continue;
      const d = (ty * canvas.width + tx) * 4;
      const da = canvas.data[d + 3]! / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0) continue;
      canvas.data[d] = Math.round((sprite.data[s]! * sa + canvas.data[d]! * da * (1 - sa)) / outA);
      canvas.data[d + 1] = Math.round(
        (sprite.data[s + 1]! * sa + canvas.data[d + 1]! * da * (1 - sa)) / outA,
      );
      canvas.data[d + 2] = Math.round(
        (sprite.data[s + 2]! * sa + canvas.data[d + 2]! * da * (1 - sa)) / outA,
      );
      canvas.data[d + 3] = Math.round(outA * 255);
    }
  }
  return canvas;
}

/**
 * Full non-destructive processing pipeline for a single SliceRegion.
 */
export function processSlice(
  source: PixelBuffer,
  slice: SliceRegion,
  overrideTransform?: Partial<SliceTransform>,
): PixelBuffer {
  const tf: SliceTransform = { ...slice.transform, ...overrideTransform };
  let work = cropBuffer(source, slice.rect);

  if (tf.removeBg.enabled) {
    work = removeSolidBackground(
      work,
      tf.removeBg.keyColor,
      tf.removeBg.tolerance,
      tf.removeBg.defringe,
    );
  }

  if (tf.trimAlpha) {
    const bounds = computeAlphaBounds(work);
    if (bounds) {
      work = cropBuffer(work, bounds);
    }
  }

  if (tf.flipX) work = flipHorizontal(work);
  if (tf.flipY) work = flipVertical(work);
  if (tf.rotationDeg !== 0) work = rotateBuffer(work, tf.rotationDeg, tf.interpolation);

  const canvasW = Math.max(16, Math.round(tf.targetWidth));
  const canvasH = Math.max(16, Math.round(tf.targetHeight));
  const pad = Math.max(0, Math.min(0.4, tf.paddingRatio));
  const availW = Math.max(1, Math.floor(canvasW * (1 - pad * 2)));
  const availH = Math.max(1, Math.floor(canvasH * (1 - pad * 2)));

  const scale = Math.min(availW / work.width, availH / work.height);
  const scaledW = Math.max(1, Math.round(work.width * scale));
  const scaledH = Math.max(1, Math.round(work.height * scale));
  const resized = resizeBuffer(work, scaledW, scaledH, tf.interpolation);

  const out = createBlankBuffer(canvasW, canvasH);
  const placeX = Math.round((canvasW - scaledW) / 2 + tf.offsetX);
  const padBottomPx = Math.round(canvasH * pad);
  const placeY =
    tf.alignment === 'bottom-baseline'
      ? Math.round(canvasH - padBottomPx - scaledH + tf.offsetY)
      : Math.round((canvasH - scaledH) / 2 + tf.offsetY);

  return compositeOntoCanvas(out, resized, placeX, placeY);
}
