import type { PixelBuffer, Rect, SliceRegion, SliceTransform } from './types.js';

const SLICE_PALETTE = [
  '#2dd4bf',
  '#f59e0b',
  '#38bdf8',
  '#a78bfa',
  '#fb7185',
  '#4ade80',
  '#f97316',
  '#e879f9',
];

let sliceCounter = 0;

export function makeSliceId(prefix = 'slice'): string {
  sliceCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${sliceCounter}`;
}

export function createDefaultTransform(targetWidth = 256, targetHeight = 256): SliceTransform {
  return {
    removeBg: {
      enabled: false,
      keyColor: [255, 255, 255],
      tolerance: 28,
      defringe: true,
    },
    trimAlpha: true,
    paddingRatio: 0.08,
    targetWidth,
    targetHeight,
    alignment: 'bottom-baseline',
    offsetX: 0,
    offsetY: 0,
    flipX: false,
    flipY: false,
    rotationDeg: 0,
    interpolation: 'bilinear',
  };
}

export interface GridSliceOptions {
  rows: number;
  cols: number;
  marginX?: number;
  marginY?: number;
  paddingX?: number;
  paddingY?: number;
  skipEmpty?: boolean;
  pixels?: PixelBuffer;
  targetWidth?: number;
  targetHeight?: number;
}

function hasOpaquePixelsInRect(pixels: PixelBuffer, rect: Rect, alphaThreshold = 10): boolean {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(pixels.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(pixels.height, Math.ceil(rect.y + rect.height));
  for (let y = y0; y < y1; y++) {
    const rowOff = y * pixels.width * 4;
    for (let x = x0; x < x1; x++) {
      if (pixels.data[rowOff + x * 4 + 3]! > alphaThreshold) return true;
    }
  }
  return false;
}

/**
 * Slices a sheet into an even Row x Col grid (ideal for turnaround sheets & Graphic_Linked 4x4).
 */
export function sliceByGrid(
  width: number,
  height: number,
  options: GridSliceOptions,
): SliceRegion[] {
  const rows = Math.max(1, Math.min(16, Math.round(options.rows)));
  const cols = Math.max(1, Math.min(16, Math.round(options.cols)));
  const marginX = Math.max(0, options.marginX ?? 0);
  const marginY = Math.max(0, options.marginY ?? 0);
  const padX = Math.max(0, options.paddingX ?? 0);
  const padY = Math.max(0, options.paddingY ?? 0);

  const usableW = Math.max(1, width - marginX * 2 - padX * (cols - 1));
  const usableH = Math.max(1, height - marginY * 2 - padY * (rows - 1));
  const cellW = Math.floor(usableW / cols);
  const cellH = Math.floor(usableH / rows);

  const results: SliceRegion[] = [];
  let idx = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rect: Rect = {
        x: marginX + c * (cellW + padX),
        y: marginY + r * (cellH + padY),
        width: cellW,
        height: cellH,
      };
      if (options.skipEmpty && options.pixels && !hasOpaquePixelsInRect(options.pixels, rect)) {
        continue;
      }
      idx += 1;
      results.push({
        id: makeSliceId('grid'),
        label: `网格 #${idx} (R${r + 1}C${c + 1})`,
        rect,
        colorTag: SLICE_PALETTE[(idx - 1) % SLICE_PALETTE.length]!,
        transform: createDefaultTransform(options.targetWidth ?? 256, options.targetHeight ?? 256),
      });
    }
  }

  return results;
}

export interface AutoIslandOptions {
  alphaThreshold?: number;
  /** Minimum bounding-box area (px^2) to ignore dust specks */
  minArea?: number;
  /** Merge nearby bounding boxes within this pixel gap (e.g. detached antennas) */
  mergeGap?: number;
  /** Extra padding around each detected box */
  expandMargin?: number;
  maxSlices?: number;
  targetWidth?: number;
  targetHeight?: number;
}

function boxesOverlapWithGap(a: Rect, b: Rect, gap: number): boolean {
  return (
    a.x - gap <= b.x + b.width &&
    a.x + a.width + gap >= b.x &&
    a.y - gap <= b.y + b.height &&
    a.y + a.height + gap >= b.y
  );
}

function unionRect(a: Rect, b: Rect): Rect {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x + a.width, b.x + b.width);
  const maxY = Math.max(a.y + a.height, b.y + b.height);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Detects independent alpha islands in a transparent multi-view PNG or sprite sheet.
 * Uses iterative BFS (safe for large 4K sheets) + proximity box merging + reading-order sort.
 */
export function detectAlphaIslands(
  pixels: PixelBuffer,
  options: AutoIslandOptions = {},
): SliceRegion[] {
  const { width, height, data } = pixels;
  const alphaThreshold = options.alphaThreshold ?? 12;
  const minArea = options.minArea ?? 64;
  const mergeGap = options.mergeGap ?? 6;
  const expandMargin = options.expandMargin ?? 4;
  const maxSlices = options.maxSlices ?? 32;

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const rawBoxes: Rect[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const startIdx = y * width + x;
      if (visited[startIdx] === 1) continue;
      if (data[startIdx * 4 + 3]! <= alphaThreshold) continue;

      visited[startIdx] = 1;
      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;

      while (head < tail) {
        const cur = queue[head++]!;
        const cx = cur % width;
        const cy = (cur - cx) / width;
        count++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // 4-neighbor BFS
        if (cx > 0) {
          const n = cur - 1;
          if (!visited[n] && data[n * 4 + 3]! > alphaThreshold) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cx + 1 < width) {
          const n = cur + 1;
          if (!visited[n] && data[n * 4 + 3]! > alphaThreshold) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = cur - width;
          if (!visited[n] && data[n * 4 + 3]! > alphaThreshold) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy + 1 < height) {
          const n = cur + width;
          if (!visited[n] && data[n * 4 + 3]! > alphaThreshold) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (count >= Math.min(16, minArea)) {
        rawBoxes.push({
          x: minX,
          y: minY,
          width: maxX - minX + 1,
          height: maxY - minY + 1,
        });
      }
    }
  }

  // Merge nearby boxes iteratively (keeps detached barrels/antennas grouped with their body)
  let merged = [...rawBoxes];
  let didMerge = true;
  while (didMerge) {
    didMerge = false;
    const next: Rect[] = [];
    const consumed = new Uint8Array(merged.length);
    for (let i = 0; i < merged.length; i++) {
      if (consumed[i]) continue;
      let box = merged[i]!;
      consumed[i] = 1;
      for (let j = i + 1; j < merged.length; j++) {
        if (consumed[j]) continue;
        if (boxesOverlapWithGap(box, merged[j]!, mergeGap)) {
          box = unionRect(box, merged[j]!);
          consumed[j] = 1;
          didMerge = true;
        }
      }
      next.push(box);
    }
    merged = next;
  }

  // Filter small noise specks after merging & apply safe expansion margin
  const filtered = merged
    .filter((b) => b.width * b.height >= minArea)
    .map((b) => {
      const x0 = Math.max(0, b.x - expandMargin);
      const y0 = Math.max(0, b.y - expandMargin);
      const x1 = Math.min(width, b.x + b.width + expandMargin);
      const y1 = Math.min(height, b.y + b.height + expandMargin);
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    });

  // Sort in reading order: row-grouped top-to-bottom, then left-to-right
  const avgH =
    filtered.length > 0
      ? filtered.reduce((acc, b) => acc + b.height, 0) / filtered.length
      : 64;
  const rowTolerance = avgH * 0.45;
  filtered.sort((a, b) => {
    const cyA = a.y + a.height / 2;
    const cyB = b.y + b.height / 2;
    if (Math.abs(cyA - cyB) > rowTolerance) return cyA - cyB;
    return a.x - b.x;
  });

  return filtered.slice(0, maxSlices).map((rect, i) => ({
    id: makeSliceId('auto'),
    label: `切片 #${i + 1}`,
    rect,
    colorTag: SLICE_PALETTE[i % SLICE_PALETTE.length]!,
    transform: createDefaultTransform(options.targetWidth ?? 256, options.targetHeight ?? 256),
  }));
}

export function createFullImageSlice(width: number, height: number, label = '整图'): SliceRegion {
  return {
    id: makeSliceId('full'),
    label,
    rect: { x: 0, y: 0, width, height },
    colorTag: SLICE_PALETTE[0]!,
    transform: createDefaultTransform(256, 256),
  };
}
