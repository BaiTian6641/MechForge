import { create } from 'zustand';
import {
  applyColorRangeToMask,
  createDefaultTransform,
  createEmptyMaskForBase,
  createFullImageSlice,
  desaturateMaskedBase,
  detectAlphaIslands,
  flipHorizontal,
  makeSliceId,
  matchSlotIdForFilename,
  paintMaskBrush,
  processSlice,
  sliceByGrid,
  type MaskChannelMode,
  type PixelBuffer,
  type Rect,
  type SliceRegion,
  type SliceTransform,
} from '@mechforge/art-pipeline';
import {
  createDefaultAsset,
  createDefaultProject,
  exportModZip,
  getTextureSlots,
  packProjectArchive,
  sanitizePathSegment,
  unpackProjectArchive,
  validateProject,
  type ApparelConfig,
  type AssetCategory,
  type BodyType,
  type CatalogSnapshot,
  type Direction,
  type ModAsset,
  type ModMetadata,
  type ModProject,
  type RenderedTextureAsset,
  type ValidationFinding,
} from '@mechforge/rimworld-core';
import {
  decodeBlobToPixelBuffer,
  generateModCoverPreview,
  pixelBufferToDataUrl,
  pixelBufferToPngBytes,
  uint8ToBase64,
} from '../lib/canvas-io';

export type StudioTab = 'slicer' | 'mask' | 'params' | 'xml' | 'export';
export type PreviewBgMode = 'checker-dark' | 'checker-light' | 'grass' | 'stone';

export interface SourceSheet {
  id: string;
  fileName: string;
  width: number;
  height: number;
  slices: SliceRegion[];
}

interface HistorySnapshot {
  project: ModProject;
  sheets: SourceSheet[];
}

const MAX_HISTORY = 40;

// Heavy binary buffers live outside serialized undo snapshots -> zero memory explosion!
const sheetPixelRegistry = new Map<string, PixelBuffer>();
const customMaskRegistry = new Map<string, PixelBuffer>();
const customBaseOverrideRegistry = new Map<string, PixelBuffer>();
let previewCoverBytes: Uint8Array | null = null;

export function getSheetPixels(sheetId: string): PixelBuffer | undefined {
  return sheetPixelRegistry.get(sheetId);
}

export function getCustomMask(assetId: string, slotId: string): PixelBuffer | undefined {
  return customMaskRegistry.get(`${assetId}::${slotId}`);
}

export function getCustomBaseOverride(assetId: string, slotId: string): PixelBuffer | undefined {
  return customBaseOverrideRegistry.get(`${assetId}::${slotId}`);
}

export function resolveSlotPixelBuffer(
  asset: ModAsset,
  slotId: string,
  sheets: SourceSheet[],
  modPrefix: string,
): PixelBuffer | null {
  const overrideBase = customBaseOverrideRegistry.get(`${asset.id}::${slotId}`);
  if (overrideBase) return overrideBase;

  const customMask = customMaskRegistry.get(`${asset.id}::${slotId}`);
  if (customMask) return customMask;

  const binding = asset.slots[slotId];
  if (binding) {
    const sheet = sheets.find((s) => s.id === binding.sourceSheetId);
    const slice = sheet?.slices.find((sl) => sl.id === binding.sliceId);
    const pixels = sheet ? sheetPixelRegistry.get(sheet.id) : undefined;
    if (pixels && slice) {
      const processed = processSlice(pixels, slice);
      return binding.mirrored ? flipHorizontal(processed) : processed;
    }
  }

  // Auto-mirror west from east if unset
  const slots = getTextureSlots(asset, modPrefix);
  const desc = slots.find((s) => s.id === slotId);
  if (desc?.autoMirrorFrom) {
    const eastBuf = resolveSlotPixelBuffer(asset, desc.autoMirrorFrom, sheets, modPrefix);
    if (eastBuf) return flipHorizontal(eastBuf);
  }

  return null;
}

interface StudioState {
  project: ModProject;
  sheets: SourceSheet[];
  activeTab: StudioTab;
  selectedAssetId: string;
  selectedSheetId: string | null;
  selectedSliceId: string | null;
  previewDirection: Direction;
  previewBodyType: BodyType;
  previewStageIndex: number;
  previewBg: PreviewBgMode;
  previewZoom: number;
  previewFourUp: boolean;
  showTileGrid: boolean;
  showOnionSkin: boolean;
  showBodySilhouette: boolean;
  showMaskOverlay: boolean;
  previewCoverDataUrl: string | null;
  pixelVersion: number;
  serverOnline: boolean;
  statusMessage: string;
  undoStack: HistorySnapshot[];
  redoStack: HistorySnapshot[];

  // Actions
  checkServerHealth: () => Promise<void>;
  setActiveTab: (tab: StudioTab) => void;
  setPreviewDirection: (dir: Direction) => void;
  setPreviewBodyType: (bt: BodyType) => void;
  setPreviewStageIndex: (idx: number) => void;
  setPreviewBg: (bg: PreviewBgMode) => void;
  setPreviewZoom: (zoom: number) => void;
  toggleOption: (
    key: 'previewFourUp' | 'showTileGrid' | 'showOnionSkin' | 'showBodySilhouette' | 'showMaskOverlay',
  ) => void;
  setStatus: (msg: string) => void;

  undo: () => void;
  redo: () => void;

  updateMetadata: (patch: Partial<ModMetadata>) => void;
  addAsset: (category: AssetCategory) => void;
  deleteAsset: (assetId: string) => void;
  selectAsset: (assetId: string) => void;
  updateAsset: (assetId: string, patch: Partial<ModAsset>) => void;
  updateAssetConfig: (assetId: string, patch: Record<string, unknown>) => void;
  copyApparelBodyTypeToAll: (assetId: string, sourceBodyType: BodyType) => void;

  importSourceBlob: (fileName: string, blob: Blob, autoMapToSelected?: boolean) => Promise<string>;
  loadDemoFixtures: () => Promise<void>;
  selectSheet: (sheetId: string | null) => void;
  selectSlice: (sliceId: string | null) => void;
  runGridSlice: (sheetId: string, rows: number, cols: number) => void;
  runAutoIslandSlice: (sheetId: string, minArea?: number, mergeGap?: number) => void;
  addManualSlice: (sheetId: string, rect: Rect) => void;
  updateSliceRect: (sheetId: string, sliceId: string, rect: Rect) => void;
  equalizeSheetSliceSizes: (sheetId: string, referenceSliceId: string) => void;
  updateSliceTransform: (sheetId: string, sliceId: string, patch: Partial<SliceTransform>) => void;
  applyTransformToSheet: (sheetId: string, transform: SliceTransform) => void;
  deleteSlice: (sheetId: string, sliceId: string) => void;

  bindSlot: (assetId: string, slotId: string, sheetId: string, sliceId: string, mirrored?: boolean) => void;
  unbindSlot: (assetId: string, slotId: string) => void;
  autoMapSheetSlicesToAsset: (assetId: string, sheetId: string, kind: 'base' | 'mask') => void;

  paintMaskAt: (
    assetId: string,
    baseSlotId: string,
    maskSlotId: string,
    cx: number,
    cy: number,
    radius: number,
    mode: MaskChannelMode,
  ) => void;
  wandMaskAt: (
    assetId: string,
    baseSlotId: string,
    maskSlotId: string,
    px: number,
    py: number,
    tolerance: number,
    mode: MaskChannelMode,
  ) => void;
  clearCustomMask: (assetId: string, baseSlotId: string, maskSlotId: string) => void;
  desaturateBaseForMask: (assetId: string, baseSlotId: string, maskSlotId: string) => void;

  generateCoverFromAssets: () => Promise<void>;
  uploadCoverBlob: (blob: Blob) => Promise<void>;
  importCatalogSnapshotJson: (jsonText: string) => void;

  getValidationFindings: (requireTextures?: boolean) => ValidationFinding[];
  buildExportTextures: () => Promise<RenderedTextureAsset[]>;
  downloadZipInBrowser: () => Promise<void>;
  exportViaLocalServer: (targetDir?: string) => Promise<{ ok: boolean; folderPath?: string; zipPath?: string; error?: string }>;
  saveProjectArchive: () => Promise<void>;
  openProjectArchive: (blob: Blob) => Promise<void>;
}

const initialProject = createDefaultProject();

function pushHistory(state: StudioState): HistorySnapshot[] {
  const snap: HistorySnapshot = {
    project: structuredClone(state.project),
    sheets: structuredClone(state.sheets),
  };
  const next = [...state.undoStack, snap];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  project: initialProject,
  sheets: [],
  activeTab: 'slicer',
  selectedAssetId: initialProject.assets[0]!.id,
  selectedSheetId: null,
  selectedSliceId: null,
  previewDirection: 'south',
  previewBodyType: 'Male',
  previewStageIndex: 0,
  previewBg: 'checker-dark',
  previewZoom: 1,
  previewFourUp: false,
  showTileGrid: true,
  showOnionSkin: false,
  showBodySilhouette: true,
  showMaskOverlay: false,
  previewCoverDataUrl: null,
  pixelVersion: 0,
  serverOnline: false,
  statusMessage: '就绪 · 可拖入多视图 PNG 或点击顶部“载入示例素材”开始体验',
  undoStack: [],
  redoStack: [],

  checkServerHealth: async () => {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        set({ serverOnline: true });
        return;
      }
    } catch {
      // Offline / pure browser mode
    }
    set({ serverOnline: false });
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setPreviewDirection: (previewDirection) => set({ previewDirection }),
  setPreviewBodyType: (previewBodyType) => set({ previewBodyType }),
  setPreviewStageIndex: (previewStageIndex) => set({ previewStageIndex }),
  setPreviewBg: (previewBg) => set({ previewBg }),
  setPreviewZoom: (previewZoom) => set({ previewZoom }),
  toggleOption: (key) => set((s) => ({ [key]: !s[key] })),
  setStatus: (statusMessage) => set({ statusMessage }),

  undo: () => {
    const s = get();
    if (s.undoStack.length === 0) return;
    const prev = s.undoStack[s.undoStack.length - 1]!;
    const currentSnap: HistorySnapshot = {
      project: structuredClone(s.project),
      sheets: structuredClone(s.sheets),
    };
    set({
      project: prev.project,
      sheets: prev.sheets,
      undoStack: s.undoStack.slice(0, -1),
      redoStack: [...s.redoStack, currentSnap],
      selectedAssetId: prev.project.assets.some((a) => a.id === s.selectedAssetId)
        ? s.selectedAssetId
        : (prev.project.assets[0]?.id ?? ''),
      statusMessage: '已撤销上一步操作',
    });
  },

  redo: () => {
    const s = get();
    if (s.redoStack.length === 0) return;
    const next = s.redoStack[s.redoStack.length - 1]!;
    const currentSnap: HistorySnapshot = {
      project: structuredClone(s.project),
      sheets: structuredClone(s.sheets),
    };
    set({
      project: next.project,
      sheets: next.sheets,
      undoStack: [...s.undoStack, currentSnap],
      redoStack: s.redoStack.slice(0, -1),
      statusMessage: '已重做操作',
    });
  },

  updateMetadata: (patch) =>
    set((s) => ({
      undoStack: pushHistory(s),
      redoStack: [],
      project: { ...s.project, metadata: { ...s.project.metadata, ...patch } },
    })),

  addAsset: (category) =>
    set((s) => {
      const existingNames = new Set(s.project.assets.map((a) => a.defName));
      const created = createDefaultAsset(category);
      let suffix = 0;
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let candidate = created.defName;
      while (existingNames.has(candidate)) {
        candidate = `${created.defName}_${letters[suffix % letters.length]}`;
        suffix += 1;
      }
      created.defName = candidate;
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        project: { ...s.project, assets: [...s.project.assets, created] },
        selectedAssetId: created.id,
        statusMessage: `已新增资产：${created.label} (${created.defName})`,
      };
    }),

  deleteAsset: (assetId) =>
    set((s) => {
      const remaining = s.project.assets.filter((a) => a.id !== assetId);
      // Clean up custom masks/overrides for deleted asset (fixes v0.1 asset leak bug L07)
      for (const key of [...customMaskRegistry.keys()]) {
        if (key.startsWith(`${assetId}::`)) customMaskRegistry.delete(key);
      }
      for (const key of [...customBaseOverrideRegistry.keys()]) {
        if (key.startsWith(`${assetId}::`)) customBaseOverrideRegistry.delete(key);
      }
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        project: { ...s.project, assets: remaining },
        selectedAssetId: remaining[0]?.id ?? '',
        statusMessage: '已移除选中资产并清理关联缓存',
      };
    }),

  selectAsset: (selectedAssetId) => set({ selectedAssetId, previewStageIndex: 0 }),

  updateAsset: (assetId, patch) =>
    set((s) => ({
      undoStack: pushHistory(s),
      redoStack: [],
      project: {
        ...s.project,
        assets: s.project.assets.map((a) => (a.id === assetId ? ({ ...a, ...patch } as ModAsset) : a)),
      },
    })),

  updateAssetConfig: (assetId, patch) =>
    set((s) => ({
      undoStack: pushHistory(s),
      redoStack: [],
      project: {
        ...s.project,
        assets: s.project.assets.map((a) =>
          a.id === assetId
            ? ({ ...a, config: { ...a.config, ...patch } } as ModAsset)
            : a,
        ),
      },
    })),

  copyApparelBodyTypeToAll: (assetId, sourceBodyType) =>
    set((s) => {
      const asset = s.project.assets.find((a) => a.id === assetId);
      if (!asset || asset.category !== 'apparel') return s;
      const cfg = asset.config as ApparelConfig;
      const dirs: Direction[] = ['south', 'east', 'north', 'west'];
      const nextSlots = { ...asset.slots };
      for (const targetBt of cfg.enabledBodyTypes) {
        if (targetBt === sourceBodyType) continue;
        for (const d of dirs) {
          const srcBase = asset.slots[`worn.${sourceBodyType}.${d}`];
          if (srcBase) nextSlots[`worn.${targetBt}.${d}`] = { ...srcBase, slotId: `worn.${targetBt}.${d}` };
          const srcMask = asset.slots[`worn.${sourceBodyType}.${d}_m`];
          if (srcMask) nextSlots[`worn.${targetBt}.${d}_m`] = { ...srcMask, slotId: `worn.${targetBt}.${d}_m` };
        }
      }
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        project: {
          ...s.project,
          assets: s.project.assets.map((a) => (a.id === assetId ? { ...a, slots: nextSlots } : a)),
        },
        statusMessage: `已将 ${sourceBodyType} 体型贴图一键映射到全部启用体型`,
      };
    }),

  importSourceBlob: async (fileName, blob, autoMapToSelected = true) => {
    const pixels = await decodeBlobToPixelBuffer(blob);
    const sheetId = `sheet_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    sheetPixelRegistry.set(sheetId, pixels);

    // Heuristic: wide turnaround sheets or multi-sprite sheets auto-run island detection; single sprites keep full image
    const detected = detectAlphaIslands(pixels, { minArea: 256, mergeGap: 8 });
    const slices =
      detected.length >= 2 && detected.length <= 16
        ? detected
        : [createFullImageSlice(pixels.width, pixels.height, fileName.replace(/\.[^.]+$/, ''))];

    const newSheet: SourceSheet = {
      id: sheetId,
      fileName,
      width: pixels.width,
      height: pixels.height,
      slices,
    };

    set((s) => {
      let nextAssets = s.project.assets;
      let mapMsg = '';

      if (autoMapToSelected && slices.length === 1) {
        const asset = s.project.assets.find((a) => a.id === s.selectedAssetId);
        if (asset) {
          const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
          const available = getTextureSlots(asset, prefix);
          const matchedId = matchSlotIdForFilename(fileName, available);
          if (matchedId) {
            nextAssets = s.project.assets.map((a) =>
              a.id === asset.id
                ? {
                    ...a,
                    slots: {
                      ...a.slots,
                      [matchedId]: {
                        slotId: matchedId,
                        sourceSheetId: sheetId,
                        sliceId: slices[0]!.id,
                        width: slices[0]!.transform.targetWidth,
                        height: slices[0]!.transform.targetHeight,
                      },
                    },
                  }
                : a,
            );
            mapMsg = ` · 已按文件名自动匹配至槽位 ${matchedId}`;
          }
        }
      }

      return {
        undoStack: pushHistory(s),
        redoStack: [],
        sheets: [...s.sheets, newSheet],
        project: { ...s.project, assets: nextAssets },
        selectedSheetId: sheetId,
        selectedSliceId: slices[0]?.id ?? null,
        pixelVersion: s.pixelVersion + 1,
        statusMessage: `已导入 ${fileName} (${pixels.width}×${pixels.height}，检测到 ${slices.length} 个切片)${mapMsg}`,
      };
    });

    return sheetId;
  },

  loadDemoFixtures: async () => {
    const demoFiles = [
      'mech_turnaround_4view.png',
      'mech_mask_4view.png',
      'mech_turret_top.png',
      'weapons_sheet_2x2.png',
      'apparel_armor_3view.png',
    ];
    const loadedIds: Record<string, string> = {};

    for (const name of demoFiles) {
      let res = await fetch(`/api/fixtures/${name}`).catch(() => null);
      if (!res || !res.ok) {
        res = await fetch(`/fixtures/${name}`).catch(() => null);
      }
      if (!res || !res.ok) continue;
      const blob = await res.blob();
      loadedIds[name] = await get().importSourceBlob(name, blob, false);
    }

    // Auto-wire mech turnaround + mask + turret to the default mechanoid, and weapon sheet to the default weapon!
    const state = get();
    const mech = state.project.assets.find((a) => a.category === 'mechanoid');
    if (mech && loadedIds['mech_turnaround_4view.png']) {
      get().autoMapSheetSlicesToAsset(mech.id, loadedIds['mech_turnaround_4view.png']!, 'base');
    }
    if (mech && loadedIds['mech_mask_4view.png']) {
      get().autoMapSheetSlicesToAsset(mech.id, loadedIds['mech_mask_4view.png']!, 'mask');
    }
    if (mech && loadedIds['mech_turret_top.png']) {
      const turretSheet = get().sheets.find((s) => s.id === loadedIds['mech_turret_top.png']);
      if (turretSheet?.slices[0]) {
        get().bindSlot(mech.id, 'mech.turretOverlay', turretSheet.id, turretSheet.slices[0].id);
      }
    }

    const weapon = get().project.assets.find((a) => a.category === 'weapon');
    if (weapon && loadedIds['weapons_sheet_2x2.png']) {
      const wSheet = get().sheets.find((s) => s.id === loadedIds['weapons_sheet_2x2.png']);
      if (wSheet?.slices[0]) {
        get().updateAsset(weapon.id, { shaderType: 'Cutout' });
        get().bindSlot(weapon.id, 'weapon.main', wSheet.id, wSheet.slices[0].id);
      }
    }

    if (loadedIds['mech_turnaround_4view.png']) {
      set({
        selectedSheetId: loadedIds['mech_turnaround_4view.png']!,
        selectedSliceId:
          get().sheets.find((s) => s.id === loadedIds['mech_turnaround_4view.png'])?.slices[0]?.id ?? null,
        statusMessage: '已载入 5 套示例多视图 PNG，并自动完成四向切片、CutoutComplex 遮罩与炮塔叠层映射',
      });
    }
  },

  selectSheet: (sheetId) =>
    set((s) => {
      const target = s.sheets.find((sh) => sh.id === sheetId);
      return {
        selectedSheetId: sheetId,
        selectedSliceId: target?.slices[0]?.id ?? null,
      };
    }),

  selectSlice: (selectedSliceId) => set({ selectedSliceId }),

  runGridSlice: (sheetId, rows, cols) =>
    set((s) => {
      const pixels = sheetPixelRegistry.get(sheetId);
      const sheet = s.sheets.find((sh) => sh.id === sheetId);
      if (!sheet) return s;
      const slices = sliceByGrid(sheet.width, sheet.height, {
        rows,
        cols,
        skipEmpty: Boolean(pixels),
        pixels,
      });
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        sheets: s.sheets.map((sh) => (sh.id === sheetId ? { ...sh, slices } : sh)),
        selectedSliceId: slices[0]?.id ?? null,
        statusMessage: `网格切分完成：${rows}×${cols}，保留 ${slices.length} 个有效切片`,
      };
    }),

  runAutoIslandSlice: (sheetId, minArea = 256, mergeGap = 8) =>
    set((s) => {
      const pixels = sheetPixelRegistry.get(sheetId);
      if (!pixels) return s;
      const slices = detectAlphaIslands(pixels, { minArea, mergeGap });
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        sheets: s.sheets.map((sh) => (sh.id === sheetId ? { ...sh, slices } : sh)),
        selectedSliceId: slices[0]?.id ?? null,
        statusMessage: `Alpha 自动连通域切图完成：识别出 ${slices.length} 个独立切片`,
      };
    }),

  addManualSlice: (sheetId, rect) =>
    set((s) => {
      const sheet = s.sheets.find((sh) => sh.id === sheetId);
      if (!sheet) return s;
      const created: SliceRegion = {
        id: makeSliceId('manual'),
        label: `手绘切片 #${sheet.slices.length + 1}`,
        rect,
        colorTag: '#22b8a0',
        transform: createDefaultTransform(256, 256),
      };
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        sheets: s.sheets.map((sh) =>
          sh.id === sheetId ? { ...sh, slices: [...sh.slices, created] } : sh,
        ),
        selectedSliceId: created.id,
        statusMessage: `已新增手绘切片 (${Math.round(rect.width)}×${Math.round(rect.height)})`,
      };
    }),

  updateSliceRect: (sheetId, sliceId, rect) =>
    set((s) => ({
      sheets: s.sheets.map((sh) =>
        sh.id === sheetId
          ? {
              ...sh,
              slices: sh.slices.map((sl) => (sl.id === sliceId ? { ...sl, rect } : sl)),
            }
          : sh,
      ),
      pixelVersion: s.pixelVersion + 1,
    })),

  equalizeSheetSliceSizes: (sheetId, referenceSliceId) =>
    set((s) => {
      const sheet = s.sheets.find((sh) => sh.id === sheetId);
      const ref = sheet?.slices.find((sl) => sl.id === referenceSliceId);
      if (!sheet || !ref) return s;
      const targetW = ref.rect.width;
      const targetH = ref.rect.height;
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        sheets: s.sheets.map((sh) =>
          sh.id === sheetId
            ? {
                ...sh,
                slices: sh.slices.map((sl) => {
                  const cx = sl.rect.x + sl.rect.width / 2;
                  const cy = sl.rect.y + sl.rect.height / 2;
                  const nx = Math.max(0, Math.min(sh.width - targetW, Math.round(cx - targetW / 2)));
                  const ny = Math.max(0, Math.min(sh.height - targetH, Math.round(cy - targetH / 2)));
                  return {
                    ...sl,
                    rect: {
                      x: nx,
                      y: ny,
                      width: Math.min(targetW, sh.width - nx),
                      height: Math.min(targetH, sh.height - ny),
                    },
                  };
                }),
              }
            : sh,
        ),
        pixelVersion: s.pixelVersion + 1,
        statusMessage: `已将本图集全部切片框统一为 ${targetW}×${targetH}（按中心对齐）`,
      };
    }),

  updateSliceTransform: (sheetId, sliceId, patch) =>
    set((s) => ({
      undoStack: pushHistory(s),
      redoStack: [],
      sheets: s.sheets.map((sh) =>
        sh.id === sheetId
          ? {
              ...sh,
              slices: sh.slices.map((sl) =>
                sl.id === sliceId ? { ...sl, transform: { ...sl.transform, ...patch } } : sl,
              ),
            }
          : sh,
      ),
      pixelVersion: s.pixelVersion + 1,
    })),

  applyTransformToSheet: (sheetId, transform) =>
    set((s) => ({
      undoStack: pushHistory(s),
      redoStack: [],
      sheets: s.sheets.map((sh) =>
        sh.id === sheetId
          ? {
              ...sh,
              slices: sh.slices.map((sl) => ({ ...sl, transform: structuredClone(transform) })),
            }
          : sh,
      ),
      pixelVersion: s.pixelVersion + 1,
      statusMessage: '已将当前规范化参数同步应用到本图集全部切片',
    })),

  deleteSlice: (sheetId, sliceId) =>
    set((s) => ({
      undoStack: pushHistory(s),
      redoStack: [],
      sheets: s.sheets.map((sh) =>
        sh.id === sheetId ? { ...sh, slices: sh.slices.filter((sl) => sl.id !== sliceId) } : sh,
      ),
      selectedSliceId: null,
    })),

  bindSlot: (assetId, slotId, sheetId, sliceId, mirrored = false) =>
    set((s) => {
      const sheet = s.sheets.find((sh) => sh.id === sheetId);
      const slice = sheet?.slices.find((sl) => sl.id === sliceId);
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        project: {
          ...s.project,
          assets: s.project.assets.map((a) =>
            a.id === assetId
              ? {
                  ...a,
                  slots: {
                    ...a.slots,
                    [slotId]: {
                      slotId,
                      sourceSheetId: sheetId,
                      sliceId,
                      mirrored,
                      width: slice?.transform.targetWidth,
                      height: slice?.transform.targetHeight,
                    },
                  },
                }
              : a,
          ),
        },
        pixelVersion: s.pixelVersion + 1,
        statusMessage: `已映射切片 → 槽位 ${slotId}`,
      };
    }),

  unbindSlot: (assetId, slotId) =>
    set((s) => {
      customMaskRegistry.delete(`${assetId}::${slotId}`);
      customBaseOverrideRegistry.delete(`${assetId}::${slotId}`);
      return {
        undoStack: pushHistory(s),
        redoStack: [],
        project: {
          ...s.project,
          assets: s.project.assets.map((a) => {
            if (a.id !== assetId) return a;
            const nextSlots = { ...a.slots };
            delete nextSlots[slotId];
            return { ...a, slots: nextSlots };
          }),
        },
        pixelVersion: s.pixelVersion + 1,
      };
    }),

  autoMapSheetSlicesToAsset: (assetId, sheetId, kind) =>
    set((s) => {
      const asset = s.project.assets.find((a) => a.id === assetId);
      const sheet = s.sheets.find((sh) => sh.id === sheetId);
      if (!asset || !sheet || sheet.slices.length === 0) return s;

      const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
      const targetSlots = getTextureSlots(asset, prefix).filter((sl) => sl.kind === kind);
      const nextSlots = { ...asset.slots };
      const count = Math.min(sheet.slices.length, targetSlots.length);

      for (let i = 0; i < count; i++) {
        const slot = targetSlots[i]!;
        const slice = sheet.slices[i]!;
        nextSlots[slot.id] = {
          slotId: slot.id,
          sourceSheetId: sheet.id,
          sliceId: slice.id,
          width: slice.transform.targetWidth,
          height: slice.transform.targetHeight,
        };
      }

      return {
        undoStack: pushHistory(s),
        redoStack: [],
        project: {
          ...s.project,
          assets: s.project.assets.map((a) => (a.id === assetId ? { ...a, slots: nextSlots } : a)),
        },
        pixelVersion: s.pixelVersion + 1,
        statusMessage: `已按顺序将 ${count} 个切片映射到 ${kind === 'mask' ? '遮罩' : '基础'}槽位`,
      };
    }),

  paintMaskAt: (assetId, baseSlotId, maskSlotId, cx, cy, radius, mode) => {
    const s = get();
    const asset = s.project.assets.find((a) => a.id === assetId);
    if (!asset) return;
    const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
    const baseBuf = resolveSlotPixelBuffer(asset, baseSlotId, s.sheets, prefix);
    if (!baseBuf) return;
    const existing =
      resolveSlotPixelBuffer(asset, maskSlotId, s.sheets, prefix) ?? createEmptyMaskForBase(baseBuf);
    const updated = paintMaskBrush(existing, baseBuf, cx, cy, radius, mode);
    customMaskRegistry.set(`${assetId}::${maskSlotId}`, updated);
    // Ensure slot binding marks mask present for validation
    set((cur) => ({
      project: {
        ...cur.project,
        assets: cur.project.assets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                slots: {
                  ...a.slots,
                  [maskSlotId]: a.slots[maskSlotId] ?? {
                    slotId: maskSlotId,
                    sourceSheetId: '__custom_mask__',
                    sliceId: maskSlotId,
                    width: updated.width,
                    height: updated.height,
                  },
                },
              }
            : a,
        ),
      },
      pixelVersion: cur.pixelVersion + 1,
    }));
  },

  wandMaskAt: (assetId, baseSlotId, maskSlotId, px, py, tolerance, mode) => {
    const s = get();
    const asset = s.project.assets.find((a) => a.id === assetId);
    if (!asset) return;
    const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
    const baseBuf = resolveSlotPixelBuffer(asset, baseSlotId, s.sheets, prefix);
    if (!baseBuf) return;
    const ix = Math.max(0, Math.min(baseBuf.width - 1, Math.round(px)));
    const iy = Math.max(0, Math.min(baseBuf.height - 1, Math.round(py)));
    const idx = (iy * baseBuf.width + ix) * 4;
    if (baseBuf.data[idx + 3]! < 16) return;

    const existing = resolveSlotPixelBuffer(asset, maskSlotId, s.sheets, prefix);
    const updated = applyColorRangeToMask(baseBuf, {
      targetRgb: [baseBuf.data[idx]!, baseBuf.data[idx + 1]!, baseBuf.data[idx + 2]!],
      tolerance,
      mode,
      existingMask: existing,
    });
    customMaskRegistry.set(`${assetId}::${maskSlotId}`, updated);
    set((cur) => ({
      project: {
        ...cur.project,
        assets: cur.project.assets.map((a) =>
          a.id === assetId
            ? {
                ...a,
                slots: {
                  ...a.slots,
                  [maskSlotId]: {
                    slotId: maskSlotId,
                    sourceSheetId: '__custom_mask__',
                    sliceId: maskSlotId,
                    width: updated.width,
                    height: updated.height,
                  },
                },
              }
            : a,
        ),
      },
      pixelVersion: cur.pixelVersion + 1,
      statusMessage: `魔棒已按容差 ${tolerance} 填充 ${mode === 'primary' ? '主色红通道' : mode === 'secondary' ? '副色绿通道' : '原色黑通道'}`,
    }));
  },

  clearCustomMask: (assetId, baseSlotId, maskSlotId) => {
    const s = get();
    const asset = s.project.assets.find((a) => a.id === assetId);
    if (!asset) return;
    const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
    const baseBuf = resolveSlotPixelBuffer(asset, baseSlotId, s.sheets, prefix);
    if (!baseBuf) return;
    customMaskRegistry.set(`${assetId}::${maskSlotId}`, createEmptyMaskForBase(baseBuf));
    set((cur) => ({ pixelVersion: cur.pixelVersion + 1, statusMessage: '已清空当前遮罩通道（还原全黑不染色）' }));
  },

  desaturateBaseForMask: (assetId, baseSlotId, maskSlotId) => {
    const s = get();
    const asset = s.project.assets.find((a) => a.id === assetId);
    if (!asset) return;
    const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
    const baseBuf = resolveSlotPixelBuffer(asset, baseSlotId, s.sheets, prefix);
    const maskBuf = resolveSlotPixelBuffer(asset, maskSlotId, s.sheets, prefix);
    if (!baseBuf || !maskBuf) return;
    const gray = desaturateMaskedBase(baseBuf, maskBuf);
    customBaseOverrideRegistry.set(`${assetId}::${baseSlotId}`, gray);
    set((cur) => ({
      pixelVersion: cur.pixelVersion + 1,
      statusMessage: '已将遮罩区域底图转为高明度灰度，确保游戏内 CutoutComplex 染色准确',
    }));
  },

  generateCoverFromAssets: async () => {
    const s = get();
    const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
    const sprites: PixelBuffer[] = [];
    for (const asset of s.project.assets) {
      const slots = getTextureSlots(asset, prefix);
      const firstBase = slots.find((sl) => sl.kind === 'base');
      if (!firstBase) continue;
      const buf = resolveSlotPixelBuffer(asset, firstBase.id, s.sheets, prefix);
      if (buf) sprites.push(buf);
    }
    const { pngBytes, dataUrl } = await generateModCoverPreview(
      s.project.metadata.name,
      s.project.metadata.author,
      sprites,
    );
    previewCoverBytes = pngBytes;
    set((cur) => ({
      previewCoverDataUrl: dataUrl,
      project: {
        ...cur.project,
        metadata: { ...cur.project.metadata, hasPreviewImage: true },
      },
      statusMessage: '已合成 640×360 About/Preview.png 封面图',
    }));
  },

  uploadCoverBlob: async (blob) => {
    const buf = await decodeBlobToPixelBuffer(blob);
    const pngBytes = await pixelBufferToPngBytes(buf);
    previewCoverBytes = pngBytes;
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve) => {
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    set((cur) => ({
      previewCoverDataUrl: dataUrl,
      project: {
        ...cur.project,
        metadata: { ...cur.project.metadata, hasPreviewImage: true },
      },
      statusMessage: '已导入自定义封面图（导出时自动规范化至 640×360）',
    }));
  },

  importCatalogSnapshotJson: (jsonText) => {
    const parsed = JSON.parse(jsonText) as CatalogSnapshot;
    if (!parsed || parsed.formatVersion !== 1 || !parsed.sourceModId || !Array.isArray(parsed.defs)) {
      throw new Error('无效的 CatalogSnapshot v1 JSON 文件');
    }
    set((s) => ({
      undoStack: pushHistory(s),
      redoStack: [],
      project: {
        ...s.project,
        catalogSnapshots: [...s.project.catalogSnapshots, parsed],
      },
      statusMessage: `已导入离线字典快照：${parsed.name} (${parsed.defs.length} 个定义)`,
    }));
  },

  getValidationFindings: (requireTextures = true) => {
    const s = get();
    return validateProject(s.project, { requireTextures });
  },

  buildExportTextures: async () => {
    const s = get();
    const prefix = s.project.metadata.packageId.split('.').pop() || 'studio';
    const rendered: RenderedTextureAsset[] = [];

    for (const asset of s.project.assets) {
      const slots = getTextureSlots(asset, prefix);
      for (const slot of slots) {
        // Skip optional west auto-mirror unless user explicitly bound a custom west slice (RimWorld mirrors east automatically)
        const hasExplicit = Boolean(
          asset.slots[slot.id] ||
            customMaskRegistry.has(`${asset.id}::${slot.id}`) ||
            customBaseOverrideRegistry.has(`${asset.id}::${slot.id}`),
        );
        if (!hasExplicit && slot.autoMirrorFrom) continue;
        if (!hasExplicit) continue;

        const buf = resolveSlotPixelBuffer(asset, slot.id, s.sheets, prefix);
        if (!buf) continue;
        const pngBytes = await pixelBufferToPngBytes(buf);
        rendered.push({
          relativePath: slot.relativeOutputPath,
          pngBytes,
          width: buf.width,
          height: buf.height,
        });
      }
    }

    return rendered;
  },

  downloadZipInBrowser: async () => {
    const s = get();
    const textures = await s.buildExportTextures();
    const res = await exportModZip(s.project, textures, previewCoverBytes ?? undefined);
    const blob = new Blob([res.zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = res.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    set({
      statusMessage: `已生成并下载纯净 RimWorld 1.7 Mod ZIP：${res.fileName}（共 ${res.manifest.files.length} 个文件）`,
    });
  },

  exportViaLocalServer: async (targetDir?: string) => {
    const s = get();
    const textures = await s.buildExportTextures();
    const payload = {
      project: s.project,
      textures: textures.map((t) => ({
        relativePath: t.relativePath,
        base64Png: uint8ToBase64(t.pngBytes),
        width: t.width,
        height: t.height,
      })),
      previewBase64Png: previewCoverBytes ? uint8ToBase64(previewCoverBytes) : undefined,
      targetDir,
    };

    const res = await fetch('/api/export-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = (await res.json()) as {
      ok: boolean;
      folderPath?: string;
      zipPath?: string;
      error?: string;
    };
    if (body.ok) {
      set({ statusMessage: `服务端已通过 sharp 无损优化并落盘导出：${body.folderPath}` });
    } else {
      set({ statusMessage: `导出失败：${body.error}` });
    }
    return body;
  },

  saveProjectArchive: async () => {
    const s = get();
    const sources: Array<{ id: string; pngBytes: Uint8Array }> = [];
    for (const sheet of s.sheets) {
      const buf = sheetPixelRegistry.get(sheet.id);
      if (buf) {
        sources.push({ id: sheet.id, pngBytes: await pixelBufferToPngBytes(buf) });
      }
    }
    const masks: Array<{ key: string; pngBytes: Uint8Array }> = [];
    for (const [key, buf] of customMaskRegistry.entries()) {
      masks.push({ key, pngBytes: await pixelBufferToPngBytes(buf) });
    }
    const overrides: Array<{ key: string; pngBytes: Uint8Array }> = [];
    for (const [key, buf] of customBaseOverrideRegistry.entries()) {
      overrides.push({ key, pngBytes: await pixelBufferToPngBytes(buf) });
    }

    const zipBytes = await packProjectArchive({
      project: s.project,
      sheets: s.sheets,
      sources,
      masks,
      overrides,
      coverPngBytes: previewCoverBytes,
    });
    const fileName = `${sanitizePathSegment(s.project.metadata.packageId.replace(/\./g, '_'))}.rwforge.zip`;
    const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    set({ statusMessage: `已保存完整工程存档：${fileName}（含 ${sources.length} 张原图与 ${masks.length} 张遮罩）` });
  },

  openProjectArchive: async (blob) => {
    const raw = new Uint8Array(await blob.arrayBuffer());
    const unpacked = await unpackProjectArchive(raw);

    sheetPixelRegistry.clear();
    customMaskRegistry.clear();
    customBaseOverrideRegistry.clear();
    previewCoverBytes = null;

    for (const src of unpacked.sources) {
      const buf = await decodeBlobToPixelBuffer(
        new Blob([src.pngBytes.buffer as ArrayBuffer], { type: 'image/png' }),
      );
      sheetPixelRegistry.set(src.id, buf);
    }
    for (const m of unpacked.masks) {
      const buf = await decodeBlobToPixelBuffer(
        new Blob([m.pngBytes.buffer as ArrayBuffer], { type: 'image/png' }),
      );
      customMaskRegistry.set(m.key, buf);
    }
    for (const ov of unpacked.overrides) {
      const buf = await decodeBlobToPixelBuffer(
        new Blob([ov.pngBytes.buffer as ArrayBuffer], { type: 'image/png' }),
      );
      customBaseOverrideRegistry.set(ov.key, buf);
    }

    let coverUrl: string | null = null;
    if (unpacked.coverPngBytes && unpacked.coverPngBytes.length > 0) {
      previewCoverBytes = unpacked.coverPngBytes;
      const cBuf = await decodeBlobToPixelBuffer(
        new Blob([unpacked.coverPngBytes.buffer as ArrayBuffer], { type: 'image/png' }),
      );
      coverUrl = pixelBufferToDataUrl(cBuf);
    }

    const sheets = unpacked.sheets as SourceSheet[];
    set((cur) => ({
      project: unpacked.project,
      sheets,
      selectedAssetId: unpacked.project.assets[0]?.id ?? '',
      selectedSheetId: sheets[0]?.id ?? null,
      selectedSliceId: sheets[0]?.slices[0]?.id ?? null,
      previewCoverDataUrl: coverUrl,
      previewStageIndex: 0,
      undoStack: [],
      redoStack: [],
      pixelVersion: cur.pixelVersion + 1,
      statusMessage: `已恢复工程：${unpacked.project.metadata.name}（${unpacked.project.assets.length} 个资产，${sheets.length} 张原图）`,
    }));
  },
}));
