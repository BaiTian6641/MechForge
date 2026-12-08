import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  FlipHorizontal,
  Grid2X2,
  ImagePlus,
  Layers,
  ScanSearch,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { processSlice, type Rect } from '@mechforge/art-pipeline';
import { getTextureSlots, type ApparelConfig } from '@mechforge/rimworld-core';
import { drawPixelBufferToCanvas, pixelBufferToDataUrl } from '../lib/canvas-io';
import {
  getSheetPixels,
  resolveSlotPixelBuffer,
  useStudioStore,
} from '../store/studioStore';

export function SlicerStage() {
  const project = useStudioStore((s) => s.project);
  const sheets = useStudioStore((s) => s.sheets);
  const selectedAssetId = useStudioStore((s) => s.selectedAssetId);
  const selectedSheetId = useStudioStore((s) => s.selectedSheetId);
  const selectedSliceId = useStudioStore((s) => s.selectedSliceId);
  const pixelVersion = useStudioStore((s) => s.pixelVersion);

  const importSourceBlob = useStudioStore((s) => s.importSourceBlob);
  const loadDemoFixtures = useStudioStore((s) => s.loadDemoFixtures);
  const selectSheet = useStudioStore((s) => s.selectSheet);
  const selectSlice = useStudioStore((s) => s.selectSlice);
  const runGridSlice = useStudioStore((s) => s.runGridSlice);
  const runAutoIslandSlice = useStudioStore((s) => s.runAutoIslandSlice);
  const addManualSlice = useStudioStore((s) => s.addManualSlice);
  const updateSliceRect = useStudioStore((s) => s.updateSliceRect);
  const equalizeSheetSliceSizes = useStudioStore((s) => s.equalizeSheetSliceSizes);
  const updateSliceTransform = useStudioStore((s) => s.updateSliceTransform);
  const applyTransformToSheet = useStudioStore((s) => s.applyTransformToSheet);
  const deleteSlice = useStudioStore((s) => s.deleteSlice);
  const bindSlot = useStudioStore((s) => s.bindSlot);
  const unbindSlot = useStudioStore((s) => s.unbindSlot);
  const autoMapSheetSlicesToAsset = useStudioStore((s) => s.autoMapSheetSlicesToAsset);
  const copyApparelBodyTypeToAll = useStudioStore((s) => s.copyApparelBodyTypeToAll);

  const [gridRows, setGridRows] = useState(1);
  const [gridCols, setGridCols] = useState(4);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [sheetZoom, setSheetZoom] = useState(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Interactive marquee / move / resize state
  const interactionRef = useRef<{
    mode: 'create' | 'move' | 'resize';
    sliceId?: string;
    startImgX: number;
    startImgY: number;
    origRect?: Rect;
  } | null>(null);
  const [draftRect, setDraftRect] = useState<Rect | null>(null);

  const asset = project.assets.find((a) => a.id === selectedAssetId);
  const sheet = sheets.find((sh) => sh.id === selectedSheetId) ?? sheets[0] ?? null;
  const activeSlice = sheet?.slices.find((sl) => sl.id === selectedSliceId) ?? sheet?.slices[0] ?? null;
  const modPrefix = project.metadata.packageId.split('.').pop() || 'studio';

  const slots = useMemo(
    () => (asset ? getTextureSlots(asset, modPrefix) : []),
    [asset, modPrefix],
  );

  // Compute thumbnails for current asset slots
  const slotThumbs = useMemo(() => {
    if (!asset) return {} as Record<string, string>;
    const map: Record<string, string> = {};
    for (const sl of slots) {
      const buf = resolveSlotPixelBuffer(asset, sl.id, sheets, modPrefix);
      if (buf) map[sl.id] = pixelBufferToDataUrl(buf);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset, slots, sheets, modPrefix, pixelVersion]);

  // Selected slice preview thumbnail
  const selectedSlicePreview = useMemo(() => {
    if (!sheet || !activeSlice) return null;
    const pixels = getSheetPixels(sheet.id);
    if (!pixels) return null;
    return pixelBufferToDataUrl(processSlice(pixels, activeSlice));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, activeSlice, pixelVersion]);

  // Keyboard micro-nudge (Arrow keys = 1px, Shift+Arrow = 8px) and Delete for active slice
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!sheet || !activeSlice) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const step = e.shiftKey ? 8 : 1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateSliceRect(sheet.id, activeSlice.id, {
          ...activeSlice.rect,
          x: Math.max(0, activeSlice.rect.x - step),
        });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateSliceRect(sheet.id, activeSlice.id, {
          ...activeSlice.rect,
          x: Math.min(sheet.width - activeSlice.rect.width, activeSlice.rect.x + step),
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateSliceRect(sheet.id, activeSlice.id, {
          ...activeSlice.rect,
          y: Math.max(0, activeSlice.rect.y - step),
        });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateSliceRect(sheet.id, activeSlice.id, {
          ...activeSlice.rect,
          y: Math.min(sheet.height - activeSlice.rect.height, activeSlice.rect.y + step),
        });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sheet.slices.length > 1) {
        e.preventDefault();
        deleteSlice(sheet.id, activeSlice.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sheet, activeSlice, updateSliceRect, deleteSlice]);

  // Draw active source sheet + slice bounding boxes onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sheet) return;
    const pixels = getSheetPixels(sheet.id);
    if (!pixels) return;

    drawPixelBufferToCanvas(canvas, pixels);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    sheet.slices.forEach((sl, idx) => {
      const isSel = sl.id === activeSlice?.id;
      ctx.save();
      ctx.strokeStyle = isSel ? '#22b8a0' : sl.colorTag;
      ctx.lineWidth = isSel ? 3 : 2;
      ctx.strokeRect(sl.rect.x + 1, sl.rect.y + 1, sl.rect.width - 2, sl.rect.height - 2);
      if (isSel) {
        ctx.fillStyle = 'rgba(34, 184, 160, 0.14)';
        ctx.fillRect(sl.rect.x, sl.rect.y, sl.rect.width, sl.rect.height);
        // Bottom-right resize handle
        ctx.fillStyle = '#22b8a0';
        ctx.fillRect(sl.rect.x + sl.rect.width - 10, sl.rect.y + sl.rect.height - 10, 10, 10);
      }
      // Clean top-left label pill inside box
      const tagText = `#${idx + 1}`;
      ctx.font = '600 13px Inter, sans-serif';
      const tw = ctx.measureText(tagText).width + 10;
      ctx.fillStyle = isSel ? '#22b8a0' : 'rgba(11, 17, 23, 0.85)';
      ctx.fillRect(sl.rect.x, Math.max(0, sl.rect.y), tw, 20);
      ctx.fillStyle = isSel ? '#061412' : '#edf3f7';
      ctx.fillText(tagText, sl.rect.x + 5, Math.max(0, sl.rect.y) + 14);
      ctx.restore();
    });

    if (draftRect) {
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(draftRect.x, draftRect.y, draftRect.width, draftRect.height);
      ctx.restore();
    }
  }, [sheet, activeSlice, draftRect, pixelVersion]);

  const toImageCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * scaleY)),
    };
  };

  const handleCanvasDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sheet) return;
    const pt = toImageCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    // Check resize handle on active slice first
    if (activeSlice) {
      const hx = activeSlice.rect.x + activeSlice.rect.width;
      const hy = activeSlice.rect.y + activeSlice.rect.height;
      if (Math.abs(pt.x - hx) <= 14 && Math.abs(pt.y - hy) <= 14) {
        interactionRef.current = {
          mode: 'resize',
          sliceId: activeSlice.id,
          startImgX: pt.x,
          startImgY: pt.y,
          origRect: { ...activeSlice.rect },
        };
        return;
      }
    }

    // Check hit on any existing slice
    const hit = [...sheet.slices]
      .reverse()
      .find(
        (sl) =>
          pt.x >= sl.rect.x &&
          pt.x <= sl.rect.x + sl.rect.width &&
          pt.y >= sl.rect.y &&
          pt.y <= sl.rect.y + sl.rect.height,
      );
    if (hit) {
      selectSlice(hit.id);
      interactionRef.current = {
        mode: 'move',
        sliceId: hit.id,
        startImgX: pt.x,
        startImgY: pt.y,
        origRect: { ...hit.rect },
      };
      return;
    }

    // Otherwise draw new free-form slice
    interactionRef.current = { mode: 'create', startImgX: pt.x, startImgY: pt.y };
    setDraftRect({ x: pt.x, y: pt.y, width: 1, height: 1 });
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const inter = interactionRef.current;
    if (!inter || !sheet) return;
    const pt = toImageCoords(e);

    if (inter.mode === 'create') {
      const x = Math.min(inter.startImgX, pt.x);
      const y = Math.min(inter.startImgY, pt.y);
      setDraftRect({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.max(4, Math.round(Math.abs(pt.x - inter.startImgX))),
        height: Math.max(4, Math.round(Math.abs(pt.y - inter.startImgY))),
      });
    } else if (inter.mode === 'move' && inter.sliceId && inter.origRect) {
      const dx = pt.x - inter.startImgX;
      const dy = pt.y - inter.startImgY;
      const nx = Math.max(0, Math.min(sheet.width - inter.origRect.width, Math.round(inter.origRect.x + dx)));
      const ny = Math.max(0, Math.min(sheet.height - inter.origRect.height, Math.round(inter.origRect.y + dy)));
      updateSliceRect(sheet.id, inter.sliceId, { ...inter.origRect, x: nx, y: ny });
    } else if (inter.mode === 'resize' && inter.sliceId && inter.origRect) {
      const nw = Math.max(16, Math.min(sheet.width - inter.origRect.x, Math.round(inter.origRect.width + (pt.x - inter.startImgX))));
      const nh = Math.max(16, Math.min(sheet.height - inter.origRect.y, Math.round(inter.origRect.height + (pt.y - inter.startImgY))));
      updateSliceRect(sheet.id, inter.sliceId, { ...inter.origRect, width: nw, height: nh });
    }
  };

  const handleCanvasUp = () => {
    const inter = interactionRef.current;
    if (inter?.mode === 'create' && draftRect && sheet && draftRect.width >= 12 && draftRect.height >= 12) {
      addManualSlice(sheet.id, draftRect);
    }
    interactionRef.current = null;
    setDraftRect(null);
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      await importSourceBlob(file.name, file, true);
    }
  };

  return (
    <div className="slicer-layout">
      {/* Left: Interactive Source Sheet & Slicing Canvas */}
      <div
        style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, borderRight: '1px solid var(--border-hairline)' }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFiles(e.dataTransfer.files);
        }}
      >
        {/* Sheet selector & upload bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 12px',
            borderBottom: '1px solid var(--border-hairline)',
            background: 'var(--bg-panel)',
            flexWrap: 'wrap',
          }}
        >
          <button type="button" className="btn-primary" onClick={() => fileInputRef.current?.click()}>
            <ImagePlus size={15} />
            <span>导入 PNG / 多视图</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/webp,image/jpeg"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {sheets.length > 0 && (
            <select
              aria-label="选择已导入源图集"
              value={sheet?.id ?? ''}
              onChange={(e) => selectSheet(e.target.value)}
              style={{ width: 220, padding: '6px 28px 6px 10px' }}
            >
              {sheets.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.fileName} ({sh.width}×{sh.height})
                </option>
              ))}
            </select>
          )}

          {sheet && (
            <>
              <button
                type="button"
                onClick={() => runAutoIslandSlice(sheet.id)}
                title="自动检测透明通道连通区域并切出独立视角"
              >
                <ScanSearch size={15} />
                <span>自动轮廓切图</span>
              </button>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <input
                  type="number"
                  aria-label="网格行数"
                  min={1}
                  max={16}
                  value={gridRows}
                  onChange={(e) => setGridRows(Math.max(1, Number(e.target.value)))}
                  style={{ width: 48, padding: '5px 6px', textAlign: 'center' }}
                />
                <span className="field-hint">×</span>
                <input
                  type="number"
                  aria-label="网格列数"
                  min={1}
                  max={16}
                  value={gridCols}
                  onChange={(e) => setGridCols(Math.max(1, Number(e.target.value)))}
                  style={{ width: 48, padding: '5px 6px', textAlign: 'center' }}
                />
                <button type="button" onClick={() => runGridSlice(sheet.id, gridRows, gridCols)}>
                  <Grid2X2 size={15} />
                  <span>网格切分</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Main Slicer Canvas */}
        <div className="slicer-canvas-wrap">
          {!sheet ? (
            <div
              style={{
                textAlign: 'center',
                padding: '44px 28px',
                maxWidth: 460,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <Layers size={38} color="var(--accent)" />
              <h2 style={{ margin: 0, fontSize: 18 }}>拖入多视图 PNG 或任意美术素材</h2>
              <p className="field-hint" style={{ margin: 0, fontSize: 14 }}>
                支持 4 向合图（Turnaround）、2×2 武器图集、服装三视图或散图 PNG。导入后可在画布内直接自动切块、网格分割或框选重映射。
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="btn-primary" onClick={() => fileInputRef.current?.click()}>
                  <ImagePlus size={15} />
                  <span>选择本地图片</span>
                </button>
                <button type="button" onClick={() => void loadDemoFixtures()}>
                  <Sparkles size={15} />
                  <span>载入内置 5 套示例多视图</span>
                </button>
              </div>
            </div>
          ) : (
            <div style={{ padding: 24 }}>
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasDown}
                onPointerMove={handleCanvasMove}
                onPointerUp={handleCanvasUp}
                style={{
                  display: 'block',
                  width: Math.round(sheet.width * sheetZoom),
                  height: Math.round(sheet.height * sheetZoom),
                  maxWidth: 'none',
                  cursor: 'crosshair',
                  border: '1px solid var(--border-strong)',
                  boxShadow: '0 8px 30px rgba(0,0,0,0.45)',
                }}
              />
            </div>
          )}
        </div>

        {/* Bottom Slice Filmstrip & Quick Auto-Map Bar */}
        {sheet && (
          <div
            style={{
              padding: '10px 12px',
              background: 'var(--bg-panel)',
              borderTop: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span className="field-hint">
                共 {sheet.slices.length} 个切片（可在画布空白处框选新增，或将切片拖拽至右侧目标槽位）
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div className="segmented">
                  {[0.5, 0.75, 1, 1.5].map((z) => (
                    <button
                      key={z}
                      type="button"
                      className={sheetZoom === z ? 'active' : ''}
                      onClick={() => setSheetZoom(z)}
                      style={{ padding: '3px 7px' }}
                    >
                      {Math.round(z * 100)}%
                    </button>
                  ))}
                </div>
                {asset && (
                  <>
                    <button
                      type="button"
                      onClick={() => autoMapSheetSlicesToAsset(asset.id, sheet.id, 'base')}
                    >
                      <Wand2 size={14} />
                      <span>映射基础槽位</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => autoMapSheetSlicesToAsset(asset.id, sheet.id, 'mask')}
                    >
                      <span>映射遮罩槽位</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
              {sheet.slices.map((sl, idx) => {
                const isSel = sl.id === activeSlice?.id;
                return (
                  <div
                    key={sl.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/mechforge-slice',
                        JSON.stringify({ sheetId: sheet.id, sliceId: sl.id }),
                      );
                    }}
                    onClick={() => selectSlice(sl.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 9px',
                      borderRadius: 6,
                      border: `1px solid ${isSel ? 'var(--accent)' : 'var(--border-hairline)'}`,
                      background: isSel ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      cursor: 'grab',
                      flexShrink: 0,
                      fontSize: 13,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        background: sl.colorTag,
                        display: 'inline-block',
                      }}
                    />
                    <span>
                      #{idx + 1} ({sl.rect.width}×{sl.rect.height})
                    </span>
                    {sheet.slices.length > 1 && (
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: 2 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSlice(sheet.id, sl.id);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right Column of Slicer: Slot Remapper + Normalization Inspector */}
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflowY: 'auto', background: 'var(--bg-panel)' }}>
        <div className="section-header">
          <h2>槽位重映射</h2>
          <span className="field-hint">{asset?.defName}</span>
        </div>

        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {asset?.category === 'apparel' &&
            ((asset.config as ApparelConfig).subtype === 'clothing' ||
              (asset.config as ApparelConfig).subtype === 'armor') && (
              <button
                type="button"
                onClick={() => copyApparelBodyTypeToAll(asset.id, 'Male')}
                style={{ width: '100%' }}
              >
                <Copy size={14} />
                <span>将 Male 体型贴图一键复用到全部启用体型</span>
              </button>
            )}

          {slots.map((sl) => {
            const binding = asset?.slots[sl.id];
            const thumb = slotThumbs[sl.id];
            const isAutoMirrored = !binding && Boolean(sl.autoMirrorFrom && thumb);
            return (
              <div
                key={sl.id}
                className={`slot-item ${dragOverSlot === sl.id ? 'drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverSlot(sl.id);
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverSlot(null);
                  const raw = e.dataTransfer.getData('application/mechforge-slice');
                  if (raw && asset) {
                    const parsed = JSON.parse(raw) as { sheetId: string; sliceId: string };
                    bindSlot(asset.id, sl.id, parsed.sheetId, parsed.sliceId);
                  }
                }}
                onClick={() => {
                  if (asset && sheet && activeSlice) {
                    bindSlot(asset.id, sl.id, sheet.id, activeSlice.id);
                  }
                }}
                title="拖拽切片到此处，或点击直接绑定当前选中的切片"
              >
                <div className="slot-thumb">
                  {thumb ? (
                    <img src={thumb} alt={sl.label} />
                  ) : (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>空</span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sl.label}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      color: binding
                        ? 'var(--ok)'
                        : isAutoMirrored
                          ? 'var(--accent)'
                          : sl.required
                            ? 'var(--warn)'
                            : 'var(--text-muted)',
                    }}
                  >
                    {binding
                      ? '已映射切片'
                      : isAutoMirrored
                        ? '自动镜像东向'
                        : sl.required
                          ? '待映射（必填）'
                          : '可选槽位'}
                  </div>
                </div>
                {binding && asset && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: 5 }}
                    title="解除槽位映射"
                    onClick={(e) => {
                      e.stopPropagation();
                      unbindSlot(asset.id, sl.id);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Slice Normalization Controls */}
        {sheet && activeSlice && (
          <div style={{ borderTop: '1px solid var(--border-hairline)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 14 }}>切片坐标与规范化</strong>
              {selectedSlicePreview && (
                <img
                  src={selectedSlicePreview}
                  alt="切片规范化预览"
                  style={{ width: 32, height: 32, borderRadius: 4, border: '1px solid var(--border-strong)', background: '#0b1117' }}
                />
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {(
                [
                  ['X', 'x', 0, sheet.width - activeSlice.rect.width],
                  ['Y', 'y', 0, sheet.height - activeSlice.rect.height],
                  ['W', 'width', 8, sheet.width - activeSlice.rect.x],
                  ['H', 'height', 8, sheet.height - activeSlice.rect.y],
                ] as const
              ).map(([label, key, minVal, maxVal]) => (
                <div key={key} className="field" style={{ gap: 2 }}>
                  <label style={{ fontSize: 12 }}>{label}</label>
                  <input
                    type="number"
                    className="mono"
                    min={minVal}
                    max={Math.max(minVal, maxVal)}
                    value={Math.round(activeSlice.rect[key])}
                    onChange={(e) => {
                      const val = Math.max(minVal, Math.min(Math.max(minVal, maxVal), Math.round(Number(e.target.value) || 0)));
                      updateSliceRect(sheet.id, activeSlice.id, { ...activeSlice.rect, [key]: val });
                    }}
                    style={{ padding: '4px 6px', fontSize: 13 }}
                  />
                </div>
              ))}
            </div>

            {sheet.slices.length > 1 && (
              <button
                type="button"
                onClick={() => equalizeSheetSliceSizes(sheet.id, activeSlice.id)}
                style={{ width: '100%' }}
                title="以当前选框的 W×H 为基准，按中心对齐统一本图集全部切片框尺寸，防止四向切换大小跳动"
              >
                <span>统一本图全部切片框为 {activeSlice.rect.width}×{activeSlice.rect.height}</span>
              </button>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="field">
                <label>输出尺寸</label>
                <select
                  value={`${activeSlice.transform.targetWidth}x${activeSlice.transform.targetHeight}`}
                  onChange={(e) => {
                    const [w, h] = e.target.value.split('x').map(Number);
                    updateSliceTransform(sheet.id, activeSlice.id, { targetWidth: w!, targetHeight: h! });
                  }}
                >
                  <option value="128x128">128 × 128</option>
                  <option value="256x256">256 × 256</option>
                  <option value="512x512">512 × 512</option>
                  <option value="512x256">512 × 256 (2×1)</option>
                  <option value="256x512">256 × 512 (1×2)</option>
                </select>
              </div>
              <div className="field">
                <label>对齐基准</label>
                <select
                  value={activeSlice.transform.alignment}
                  onChange={(e) =>
                    updateSliceTransform(sheet.id, activeSlice.id, {
                      alignment: e.target.value as 'center' | 'bottom-baseline',
                    })
                  }
                >
                  <option value="bottom-baseline">脚底基线</option>
                  <option value="center">几何居中</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={activeSlice.transform.trimAlpha}
                  onChange={(e) =>
                    updateSliceTransform(sheet.id, activeSlice.id, { trimAlpha: e.target.checked })
                  }
                />
                <span>自动裁透明边</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={activeSlice.transform.flipX}
                  onChange={(e) =>
                    updateSliceTransform(sheet.id, activeSlice.id, { flipX: e.target.checked })
                  }
                />
                <FlipHorizontal size={13} />
                <span>水平镜像翻转</span>
              </label>
            </div>

            <div className="field">
              <label>安全留白：{Math.round(activeSlice.transform.paddingRatio * 100)}%</label>
              <input
                type="range"
                min={0}
                max={0.25}
                step={0.02}
                value={activeSlice.transform.paddingRatio}
                onChange={(e) =>
                  updateSliceTransform(sheet.id, activeSlice.id, { paddingRatio: Number(e.target.value) })
                }
              />
            </div>

            <div className="field">
              <label>旋转校准：{activeSlice.transform.rotationDeg}°</label>
              <input
                type="range"
                min={-180}
                max={180}
                step={15}
                value={activeSlice.transform.rotationDeg}
                onChange={(e) =>
                  updateSliceTransform(sheet.id, activeSlice.id, { rotationDeg: Number(e.target.value) })
                }
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={activeSlice.transform.removeBg.enabled}
                onChange={(e) =>
                  updateSliceTransform(sheet.id, activeSlice.id, {
                    removeBg: { ...activeSlice.transform.removeBg, enabled: e.target.checked },
                  })
                }
              />
              <span>去纯色背景（AI 原图扣底）</span>
            </label>

            {activeSlice.transform.removeBg.enabled && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="color"
                  value={`#${activeSlice.transform.removeBg.keyColor.map((c) => c.toString(16).padStart(2, '0')).join('')}`}
                  onChange={(e) => {
                    const hex = e.target.value.slice(1);
                    const rgb: [number, number, number] = [
                      parseInt(hex.slice(0, 2), 16),
                      parseInt(hex.slice(2, 4), 16),
                      parseInt(hex.slice(4, 6), 16),
                    ];
                    updateSliceTransform(sheet.id, activeSlice.id, {
                      removeBg: { ...activeSlice.transform.removeBg, keyColor: rgb },
                    });
                  }}
                />
                <input
                  type="range"
                  min={5}
                  max={110}
                  value={activeSlice.transform.removeBg.tolerance}
                  onChange={(e) =>
                    updateSliceTransform(sheet.id, activeSlice.id, {
                      removeBg: { ...activeSlice.transform.removeBg, tolerance: Number(e.target.value) },
                    })
                  }
                />
                <span className="mono" style={{ fontSize: 13 }}>
                  {activeSlice.transform.removeBg.tolerance}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => applyTransformToSheet(sheet.id, activeSlice.transform)}
              style={{ width: '100%' }}
            >
              <span>同步规范化参数到本图集全部切片</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
