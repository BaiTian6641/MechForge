import { useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Paintbrush, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { applyCutoutComplexShader, type MaskChannelMode } from '@mechforge/art-pipeline';
import { getTextureSlots } from '@mechforge/rimworld-core';
import { drawPixelBufferToCanvas } from '../lib/canvas-io';
import { resolveSlotPixelBuffer, useStudioStore } from '../store/studioStore';

export function MaskWorkshop() {
  const project = useStudioStore((s) => s.project);
  const sheets = useStudioStore((s) => s.sheets);
  const selectedAssetId = useStudioStore((s) => s.selectedAssetId);
  const pixelVersion = useStudioStore((s) => s.pixelVersion);

  const paintMaskAt = useStudioStore((s) => s.paintMaskAt);
  const wandMaskAt = useStudioStore((s) => s.wandMaskAt);
  const clearCustomMask = useStudioStore((s) => s.clearCustomMask);
  const desaturateBaseForMask = useStudioStore((s) => s.desaturateBaseForMask);
  const updateAsset = useStudioStore((s) => s.updateAsset);

  const asset = project.assets.find((a) => a.id === selectedAssetId);
  const modPrefix = project.metadata.packageId.split('.').pop() || 'studio';

  const slotPairs = useMemo(() => {
    if (!asset) return [];
    const all = getTextureSlots(asset, modPrefix);
    const bases = all.filter((s) => s.kind === 'base');
    return bases.map((b) => {
      const maskMatch =
        all.find((m) => m.kind === 'mask' && m.direction === b.direction && m.bodyType === b.bodyType && m.stageIndex === b.stageIndex) ??
        all.find((m) => m.kind === 'mask');
      return { base: b, mask: maskMatch };
    });
  }, [asset, modPrefix]);

  const [selectedBaseId, setSelectedBaseId] = useState<string>('');
  const [tool, setTool] = useState<'brush' | 'wand'>('brush');
  const [channel, setChannel] = useState<MaskChannelMode>('primary');
  const [brushRadius, setBrushRadius] = useState(14);
  const [wandTolerance, setWandTolerance] = useState(34);
  const paintingRef = useRef(false);

  const paintCanvasRef = useRef<HTMLCanvasElement>(null);
  const resultCanvasRef = useRef<HTMLCanvasElement>(null);

  const activePair =
    slotPairs.find((p) => p.base.id === selectedBaseId) ?? slotPairs[0] ?? null;

  const baseBuf = useMemo(() => {
    if (!asset || !activePair) return null;
    return resolveSlotPixelBuffer(asset, activePair.base.id, sheets, modPrefix);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset, activePair, sheets, modPrefix, pixelVersion]);

  const maskBuf = useMemo(() => {
    if (!asset || !activePair?.mask) return null;
    return resolveSlotPixelBuffer(asset, activePair.mask.id, sheets, modPrefix);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset, activePair, sheets, modPrefix, pixelVersion]);

  useEffect(() => {
    const pCanvas = paintCanvasRef.current;
    const rCanvas = resultCanvasRef.current;
    if (!pCanvas || !rCanvas || !baseBuf || !asset) return;

    // Left canvas: Base + translucent R/G mask overlay
    drawPixelBufferToCanvas(pCanvas, baseBuf);
    const pCtx = pCanvas.getContext('2d');
    if (pCtx && maskBuf) {
      const tmp = document.createElement('canvas');
      drawPixelBufferToCanvas(tmp, maskBuf);
      pCtx.save();
      pCtx.globalAlpha = 0.48;
      pCtx.drawImage(tmp, 0, 0, pCanvas.width, pCanvas.height);
      pCtx.restore();
    }

    // Right canvas: Real-time CutoutComplex shaded result
    const shaded = applyCutoutComplexShader(baseBuf, maskBuf, asset.color, asset.colorTwo);
    drawPixelBufferToCanvas(rCanvas, shaded);
  }, [baseBuf, maskBuf, asset, pixelVersion]);

  if (!asset) return null;

  const maskEnabled = asset.shaderType === 'CutoutComplex';

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = paintCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const applyTool = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePair?.mask) return;
    const pt = toCanvasCoords(e);
    if (tool === 'brush') {
      paintMaskAt(asset.id, activePair.base.id, activePair.mask.id, pt.x, pt.y, brushRadius, channel);
    } else {
      wandMaskAt(asset.id, activePair.base.id, activePair.mask.id, pt.x, pt.y, wandTolerance, channel);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      <div
        style={{
          padding: '10px 14px',
          background: 'var(--bg-panel)',
          borderBottom: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        {!maskEnabled ? (
          <>
            <span className="field-hint">当前资产着色器为 {asset.shaderType}，需切换为 CutoutComplex 以启用双色 Mask 遮罩。</span>
            <button
              type="button"
              className="btn-primary"
              onClick={() => updateAsset(asset.id, { shaderType: 'CutoutComplex' })}
            >
              切换为 CutoutComplex 着色器
            </button>
          </>
        ) : (
          <>
            <select
              aria-label="选择要编辑遮罩的贴图槽位"
              value={activePair?.base.id ?? ''}
              onChange={(e) => setSelectedBaseId(e.target.value)}
              style={{ width: 220 }}
            >
              {slotPairs.map((p) => (
                <option key={p.base.id} value={p.base.id}>
                  {p.base.label}
                </option>
              ))}
            </select>

            <div className="segmented">
              <button type="button" className={tool === 'brush' ? 'active' : ''} onClick={() => setTool('brush')}>
                <Paintbrush size={14} />
                <span>画笔</span>
              </button>
              <button type="button" className={tool === 'wand' ? 'active' : ''} onClick={() => setTool('wand')}>
                <Wand2 size={14} />
                <span>魔棒选色</span>
              </button>
            </div>

            <div className="segmented">
              <button
                type="button"
                className={channel === 'primary' ? 'active' : ''}
                onClick={() => setChannel('primary')}
              >
                <span style={{ width: 8, height: 8, borderRadius: 2, background: '#ef4444' }} />
                <span>红 · 主色</span>
              </button>
              <button
                type="button"
                className={channel === 'secondary' ? 'active' : ''}
                onClick={() => setChannel('secondary')}
              >
                <span style={{ width: 8, height: 8, borderRadius: 2, background: '#22c55e' }} />
                <span>绿 · 副色</span>
              </button>
              <button
                type="button"
                className={channel === 'clear' ? 'active' : ''}
                onClick={() => setChannel('clear')}
              >
                <Eraser size={14} />
                <span>黑 · 保留原色</span>
              </button>
            </div>

            {tool === 'brush' ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, width: 168 }}>
                <span className="field-hint" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>笔径</span>
                <input
                  type="range"
                  min={3}
                  max={48}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                />
                <span className="mono" style={{ fontSize: 13, flexShrink: 0 }}>{brushRadius}</span>
              </div>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, width: 168 }}>
                <span className="field-hint" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>容差</span>
                <input
                  type="range"
                  min={8}
                  max={100}
                  value={wandTolerance}
                  onChange={(e) => setWandTolerance(Number(e.target.value))}
                />
                <span className="mono" style={{ fontSize: 13, flexShrink: 0 }}>{wandTolerance}</span>
              </div>
            )}

            {activePair?.mask && (
              <>
                <button
                  type="button"
                  onClick={() => desaturateBaseForMask(asset.id, activePair.base.id, activePair.mask!.id)}
                  title="将遮罩覆盖区域的底图转为中性高明度灰度，避免游戏内乘法染色发黑"
                >
                  <Sparkles size={14} />
                  <span>底图染色灰度优化</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => clearCustomMask(asset.id, activePair.base.id, activePair.mask!.id)}
                >
                  <RotateCcw size={14} />
                  <span>清空遮罩</span>
                </button>
              </>
            )}
          </>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 18 }}>
        {!baseBuf ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
            当前槽位尚未绑定底图。请先在“切图与重映射”页导入多视图素材并绑定到槽位。
          </div>
        ) : (
          <div className="mask-split-grid">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <strong style={{ fontSize: 14 }}>绘制画布（底图 + 遮罩叠层）</strong>
              <div className="slicer-canvas-wrap" style={{ borderRadius: 6, border: '1px solid var(--border-strong)', padding: 12 }}>
                <canvas
                  ref={paintCanvasRef}
                  onPointerDown={(e) => {
                    paintingRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    applyTool(e);
                  }}
                  onPointerMove={(e) => {
                    if (paintingRef.current && tool === 'brush') applyTool(e);
                  }}
                  onPointerUp={() => {
                    paintingRef.current = false;
                  }}
                  style={{
                    width: '100%',
                    maxWidth: 296,
                    aspectRatio: '1 / 1',
                    imageRendering: 'pixelated',
                    cursor: tool === 'brush' ? 'crosshair' : 'pointer',
                  }}
                />
              </div>
              <span className="field-hint" style={{ overflowWrap: 'anywhere' }}>
                画笔自动贴合底图透明轮廓，不会涂出边缘。导出时将自动生成 RimWorld 标准 <span className="mono">{activePair?.mask?.relativeOutputPath}</span>。
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <strong style={{ fontSize: 14 }}>实时 CutoutComplex 染色模拟</strong>
              <div className="slicer-canvas-wrap" style={{ borderRadius: 6, border: '1px solid var(--border-strong)', padding: 12 }}>
                <canvas
                  ref={resultCanvasRef}
                  style={{ width: '100%', maxWidth: 296, aspectRatio: '1 / 1', imageRendering: 'pixelated' }}
                />
              </div>
              <span className="field-hint">
                红通道映射主色 <span className="mono">({asset.color.join(', ')})</span>，绿通道映射副色{' '}
                <span className="mono">({asset.colorTwo.join(', ')})</span>，黑色区域保留原图色彩。
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
