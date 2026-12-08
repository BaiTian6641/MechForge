import type { FilenameInference } from './types.js';

const BODY_TYPES = ['Male', 'Female', 'Thin', 'Hulk', 'Fat'] as const;

/**
 * Infers RimWorld directional, mask, bodyType, and stack roles from an uploaded filename.
 */
export function inferFromFilename(fileName: string): FilenameInference {
  const stem = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  let work = stem;
  let isMask = false;
  let direction: FilenameInference['direction'];
  let bodyType: FilenameInference['bodyType'];
  let stackSuffix: FilenameInference['stackSuffix'];

  // 1. Directional mask suffixes (_southm, _eastm, _northm, _westm or _south_m)
  const dirMaskMatch = work.match(/(?:^|[_\-\s])(south|east|north|west)_?m$/i);
  if (dirMaskMatch) {
    direction = dirMaskMatch[1]!.toLowerCase() as FilenameInference['direction'];
    isMask = true;
    work = work.slice(0, dirMaskMatch.index);
  } else {
    // 2. Standalone mask suffix (_m or _mask)
    const maskMatch = work.match(/(?:^|[_\-\s])(m|mask)$/i);
    if (maskMatch) {
      isMask = true;
      work = work.slice(0, maskMatch.index);
    }
    // 3. Direction suffix (_south, _front, _east, _right, _north, _back, _west, _left)
    const dirMatch = work.match(/(?:^|[_\-\s])(south|east|north|west|front|back|left|right)$/i);
    if (dirMatch) {
      const token = dirMatch[1]!.toLowerCase();
      direction =
        token === 'front'
          ? 'south'
          : token === 'back'
            ? 'north'
            : token === 'right'
              ? 'east'
              : token === 'left'
                ? 'west'
                : (token as FilenameInference['direction']);
      work = work.slice(0, dirMatch.index);
    }
  }

  // 4. Apparel BodyType suffix
  for (const bt of BODY_TYPES) {
    const btRegex = new RegExp(`(?:^|[_\\-\\s])${bt}$`, 'i');
    const match = work.match(btRegex);
    if (match) {
      bodyType = bt;
      work = work.slice(0, match.index);
      break;
    }
  }

  // 5. Stack suffix (_a / _b / _c)
  if (!direction && !bodyType) {
    const stackMatch = work.match(/(?:^|[_\-\s])([abc])$/i);
    if (stackMatch) {
      stackSuffix = stackMatch[1]!.toLowerCase() as 'a' | 'b' | 'c';
      work = work.slice(0, stackMatch.index);
    }
  }

  return {
    baseName: work || stem,
    direction,
    isMask,
    bodyType,
    stackSuffix,
  };
}

/**
 * Finds the best matching slot ID for an uploaded filename among an asset's available slots.
 */
export function matchSlotIdForFilename(
  fileName: string,
  availableSlots: Array<{
    id: string;
    kind: string;
    direction?: string;
    bodyType?: string;
  }>,
): string | null {
  const info = inferFromFilename(fileName);
  const wantKind = info.isMask ? 'mask' : 'base';

  const exact = availableSlots.find((s) => {
    if (s.kind !== wantKind) return false;
    if (info.bodyType && s.bodyType !== info.bodyType) return false;
    if (info.direction && s.direction !== info.direction) return false;
    if (info.stackSuffix && !s.id.endsWith(`_${info.stackSuffix}${info.isMask ? '_m' : ''}`)) {
      return false;
    }
    return true;
  });

  if (exact) return exact.id;

  // Fallback for single-texture slots when no direction detected
  if (!info.direction && !info.bodyType) {
    const single = availableSlots.find((s) => s.kind === wantKind && !s.direction);
    if (single) return single.id;
  }

  return null;
}
