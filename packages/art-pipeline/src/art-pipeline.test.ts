import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyColorRangeToMask,
  applyCutoutComplexShader,
  createBlankBuffer,
  desaturateMaskedBase,
  detectAlphaIslands,
  flipHorizontal,
  inferFromFilename,
  matchSlotIdForFilename,
  paintMaskBrush,
  processSlice,
  sliceByGrid,
} from './index.js';
import { decodePngBytes, encodePngBytes } from './node-png.js';
import {
  createDefaultAsset,
  createDefaultProject,
  exportModZip,
  getTextureSlots,
  type RenderedTextureAsset,
} from '@mechforge/rimworld-core';

describe('@mechforge/art-pipeline', () => {
  it('infers RimWorld direction, mask, bodyType, and stack suffixes from filenames', () => {
    expect(inferFromFilename('Scout_south.png')).toMatchObject({ direction: 'south', isMask: false });
    expect(inferFromFilename('Scout_southm.png')).toMatchObject({ direction: 'south', isMask: true });
    expect(inferFromFilename('Armor_Male_eastm.png')).toMatchObject({
      bodyType: 'Male',
      direction: 'east',
      isMask: true,
    });
    expect(inferFromFilename('Alloy_b.png')).toMatchObject({ stackSuffix: 'b', isMask: false });
    expect(inferFromFilename('Rifle_m.png')).toMatchObject({ isMask: true });

    const mech = createDefaultAsset('mechanoid', 'MF_Drone');
    const slots = getTextureSlots(mech, 'studio');
    expect(matchSlotIdForFilename('Drone_eastm.png', slots)).toBe('mech.stage0.east_m');
    expect(matchSlotIdForFilename('Drone_front.png', slots)).toBe('mech.stage0.south');
  });

  it('auto-detects 4 views in reading order on the multi-view mechanoid turnaround PNG', () => {
    const fixturePath = path.resolve(process.cwd(), 'fixtures/mech_turnaround_4view.png');
    const pixels = decodePngBytes(fs.readFileSync(fixturePath));
    const slices = detectAlphaIslands(pixels, { minArea: 500, mergeGap: 10 });
    expect(slices).toHaveLength(4);
    expect(slices[0]!.rect.x).toBeLessThan(slices[1]!.rect.x);
    expect(slices[1]!.rect.x).toBeLessThan(slices[2]!.rect.x);
    expect(slices[2]!.rect.x).toBeLessThan(slices[3]!.rect.x);
  });

  it('slices 2x2 weapon sheet cleanly via grid and auto-island detection', () => {
    const fixturePath = path.resolve(process.cwd(), 'fixtures/weapons_sheet_2x2.png');
    const pixels = decodePngBytes(fs.readFileSync(fixturePath));
    const grid = sliceByGrid(pixels.width, pixels.height, { rows: 2, cols: 2, skipEmpty: true, pixels });
    expect(grid).toHaveLength(4);
    const islands = detectAlphaIslands(pixels, { minArea: 300, mergeGap: 8 });
    expect(islands).toHaveLength(4);
  });

  it('applies CutoutComplex R/G/Black tinting math accurately', () => {
    const base = createBlankBuffer(3, 1);
    // 3 white opaque pixels
    for (let x = 0; x < 3; x++) {
      base.data.set([200, 200, 200, 255], x * 4);
    }
    const mask = createBlankBuffer(3, 1);
    mask.data.set([255, 0, 0, 255], 0); // Red -> Primary
    mask.data.set([0, 255, 0, 255], 4); // Green -> Secondary
    mask.data.set([0, 0, 0, 255], 8); // Black -> Uncolored

    const out = applyCutoutComplexShader(base, mask, [255, 0, 0], [0, 255, 0]);
    expect([out.data[0], out.data[1], out.data[2]]).toEqual([200, 0, 0]);
    expect([out.data[4], out.data[5], out.data[6]]).toEqual([0, 200, 0]);
    expect([out.data[8], out.data[9], out.data[10]]).toEqual([200, 200, 200]);
  });

  it('supports magic-wand color range mask, interactive brush, and base desaturation', () => {
    const base = createBlankBuffer(8, 8);
    for (let i = 0; i < base.data.length; i += 4) {
      base.data.set([40, 120, 220, 255], i);
    }
    let mask = applyColorRangeToMask(base, {
      targetRgb: [40, 120, 220],
      tolerance: 15,
      mode: 'primary',
    });
    expect(mask.data[0]).toBe(255);
    expect(mask.data[1]).toBe(0);

    mask = paintMaskBrush(mask, base, 4, 4, 2, 'secondary');
    const centerIdx = (4 * 8 + 4) * 4;
    expect(mask.data[centerIdx]).toBe(0);
    expect(mask.data[centerIdx + 1]).toBe(255);

    const gray = desaturateMaskedBase(base, mask);
    expect(gray.data[0]).toBe(gray.data[1]);
    expect(gray.data[1]).toBe(gray.data[2]);
  });

  it('end-to-end: slices 4-view PNG + mask, normalizes to 256x256, and exports valid RimWorld 1.7 Mod ZIP', async () => {
    const baseSheet = decodePngBytes(
      fs.readFileSync(path.resolve(process.cwd(), 'fixtures/mech_turnaround_4view.png')),
    );
    const maskSheet = decodePngBytes(
      fs.readFileSync(path.resolve(process.cwd(), 'fixtures/mech_mask_4view.png')),
    );
    const baseSlices = sliceByGrid(baseSheet.width, baseSheet.height, { rows: 1, cols: 4 });
    const maskSlices = sliceByGrid(maskSheet.width, maskSheet.height, { rows: 1, cols: 4 });

    const mech = createDefaultAsset('mechanoid', 'MF_TurnaroundDrone', '四视图侦察机械体');
    const project = { ...createDefaultProject(), assets: [mech] };
    const slots = getTextureSlots(mech, 'studio');
    const dirs = ['south', 'east', 'north', 'west'] as const;
    const rendered: RenderedTextureAsset[] = [];

    dirs.forEach((dir, idx) => {
      const baseSlot = slots.find((s) => s.id === `mech.stage0.${dir}`)!;
      const maskSlot = slots.find((s) => s.id === `mech.stage0.${dir}_m`)!;
      const normBase = processSlice(baseSheet, baseSlices[idx]!);
      const normMask = processSlice(maskSheet, maskSlices[idx]!);
      expect(normBase.width).toBe(256);
      expect(normBase.height).toBe(256);
      rendered.push({
        relativePath: baseSlot.relativeOutputPath,
        pngBytes: encodePngBytes(normBase),
        width: normBase.width,
        height: normBase.height,
      });
      rendered.push({
        relativePath: maskSlot.relativeOutputPath,
        pngBytes: encodePngBytes(normMask),
        width: normMask.width,
        height: normMask.height,
      });
    });

    // Also verify flipHorizontal produces valid non-empty mirror
    const mirrored = flipHorizontal(processSlice(baseSheet, baseSlices[1]!));
    expect(mirrored.width).toBe(256);

    const exported = await exportModZip(project, rendered);
    expect(exported.manifest.dependencies).toEqual(['Ludeon.RimWorld.Biotech']);
    expect(exported.manifest.files.some((f) => f.endsWith('_southm.png'))).toBe(true);
    expect(exported.zipBytes.length).toBeGreaterThan(2000);
  });
});
