import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Grid3X3, Move, RotateCcw } from 'lucide-react';
import { applyCutoutComplexShader, type PixelBuffer } from '@mechforge/art-pipeline';
import {
  RIMWORLD_1_7_CONSTANTS,
  getTextureSlots,
  summarizeFindings,
  type AnimalConfig,
  type ApparelConfig,
  type BodyType,
  type BuildingConfig,
  type Direction,
  type MechanoidConfig,
  type ModAsset,
  type WeaponConfig,
} from '@mechforge/rimworld-core';
import { drawPixelBufferToCanvas } from '../lib/canvas-io';
import {
  resolveSlotPixelBuffer,
  useStudioStore,
  type PreviewBgMode,
} from '../store/studioStore';

const DIRS: Array<{ id: Direction; label: string }> = [
  { id: 'south', label: '南' },
  { id: 'east', label: '东' },
  { id: 'north', label: '北' },
  { id: 'west', label: '西' },
];

const BGS: Array<{ id: PreviewBgMode; label: string }> = [
  { id: 'checker-dark', label: '暗格' },
  { id: 'checker-light', label: '亮格' },
  { id: 'grass', label: '草地' },
  { id: 'stone', label: '石板' },
];

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, mode: PreviewBgMode) {
  if (mode === 'grass') {
    ctx.fillStyle = '#475c3c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3f5335';
    for (let y = 0; y < h; y += 24) {
      for (let x = 0; x < w; x += 24) {
        if (((x + y) / 24) % 2 === 0) ctx.fillRect(x, y, 24, 24);
      }
    }
    return;
  }
  if (mode === 'stone') {
    ctx.fillStyle = '#5c5f63';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4a4d51';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        ctx.strokeRect(x + 0.5, y + 0.5, 32, 32);
      }
    }
    return;
  }
  const c1 = mode === 'checker-light' ? '#d5dce3' : '#101822';
  const c2 = mode === 'checker-light' ? '#b8c3ce' : '#162230';
  const step = 16;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      ctx.fillStyle = ((x / step + y / step) & 1) === 0 ? c1 : c2;
      ctx.fillRect(x, y, step, step);
    }
  }
}

function getSlotPairForDirection(
  asset: ModAsset,
  dir: Direction,
  modPrefix: string,
  bodyType: BodyType,
  stageIndex: number,
) {
  const slots = getTextureSlots(asset, modPrefix);
  let baseSlot =
    slots.find((s) => s.kind === 'base' && s.direction === dir && (s.stageIndex === undefined || s.stageIndex === stageIndex)) ??
    slots.find((s) => s.kind === 'base' && s.direction === dir) ??
    slots.find((s) => s.kind === 'base');
  let maskSlot =
    slots.find((s) => s.kind === 'mask' && s.direction === dir && (s.stageIndex === undefined || s.stageIndex === stageIndex)) ??
    slots.find((s) => s.kind === 'mask' && s.direction === dir) ??
    slots.find((s) => s.kind === 'mask');

  if (asset.category === 'apparel') {
    const wornBase =
      slots.find((s) => s.id === `worn.${bodyType}.${dir}`) ??
      slots.find((s) => s.kind === 'base' && s.direction === dir);
    const wornMask =
      slots.find((s) => s.id === `worn.${bodyType}.${dir}_m`) ??
      slots.find((s) => s.kind === 'mask' && s.direction === dir);
    if (wornBase) baseSlot = wornBase;
    if (wornMask) maskSlot = wornMask;
  }

  const turretSlot = slots.find((s) => s.kind === 'turret');
  return { baseSlot, maskSlot, turretSlot };
}

function drawBodyTypeSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cell: number,
  bodyType: BodyType,
) {
  const torsoW =
    bodyType === 'Thin'
      ? 0.34
      : bodyType === 'Female'
        ? 0.38
        : bodyType === 'Hulk'
          ? 0.56
          : bodyType === 'Fat'
            ? 0.54
            : 0.44;
  const torsoH = bodyType === 'Hulk' ? 0.62 : bodyType === 'Fat' ? 0.58 : 0.54;
  const radius = bodyType === 'Fat' ? 22 : bodyType === 'Hulk' ? 8 : 12;

  ctx.fillStyle = 'rgba(147, 167, 186, 0.22)';
  ctx.strokeStyle = 'rgba(147, 167, 186, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.35, cell * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(cx - (cell * torsoW) / 2, cy - cell * 0.15, cell * torsoW, cell * torsoH, radius);
  ctx.fill();
  ctx.stroke();
}

function renderSpriteToOffscreen(
  asset: ModAsset,
  baseBuf: PixelBuffer,
  maskBuf: PixelBuffer | null,
  showMaskOnly: boolean,
): HTMLCanvasElement {
  let finalBuf = baseBuf;
  if (showMaskOnly && maskBuf) {
    finalBuf = maskBuf;
  } else if (asset.shaderType === 'CutoutComplex') {
    finalBuf = applyCutoutComplexShader(baseBuf, maskBuf, asset.color, asset.colorTwo);
  } else if (
    asset.color[0] !== 255 ||
    asset.color[1] !== 255 ||
    asset.color[2] !== 255
  ) {
    finalBuf = applyCutoutComplexShader(baseBuf, null, asset.color, asset.colorTwo);
  }
  const tmp = document.createElement('canvas');
  drawPixelBufferToCanvas(tmp, finalBuf);
  return tmp;
}

export function PreviewDock() {
  const project = useStudioStore((s) => s.project);
  const sheets = useStudioStore((s) => s.sheets);
  const selectedAssetId = useStudioStore((s) => s.selectedAssetId);
  const previewDirection = useStudioStore((s) => s.previewDirection);
  const previewBodyType = useStudioStore((s) => s.previewBodyType);
  const previewStageIndex = useStudioStore((s) => s.previewStageIndex);
  const previewBg = useStudioStore((s) => s.previewBg);
  const previewZoom = useStudioStore((s) => s.previewZoom);
  const previewFourUp = useStudioStore((s) => s.previewFourUp);
  const showTileGrid = useStudioStore((s) => s.showTileGrid);
  const showOnionSkin = useStudioStore((s) => s.showOnionSkin);
  const showBodySilhouette = useStudioStore((s) => s.showBodySilhouette);
  const showMaskOverlay = useStudioStore((s) => s.showMaskOverlay);
  const pixelVersion = useStudioStore((s) => s.pixelVersion);

  const setPreviewDirection = useStudioStore((s) => s.setPreviewDirection);
  const setPreviewBodyType = useStudioStore((s) => s.setPreviewBodyType);
  const setPreviewStageIndex = useStudioStore((s) => s.setPreviewStageIndex);
  const setPreviewBg = useStudioStore((s) => s.setPreviewBg);
  const setPreviewZoom = useStudioStore((s) => s.setPreviewZoom);
  const toggleOption = useStudioStore((s) => s.toggleOption);
  const updateAssetConfig = useStudioStore((s) => s.updateAssetConfig);
  const setActiveTab = useStudioStore((s) => s.setActiveTab);
  const getValidationFindings = useStudioStore((s) => s.getValidationFindings);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; initX: number; initZ: number; initAngle: number } | null>(null);

  const asset = project.assets.find((a) => a.id === selectedAssetId);
  const modPrefix = project.metadata.packageId.split('.').pop() || 'studio';
  const findings = useMemo(
    () => getValidationFindings(true),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, sheets, pixelVersion],
  );
  const summary = useMemo(() => summarizeFindings(findings), [findings]);

  // Interactive handle support check
  const canDragTurret =
    Boolean(asset && asset.category === 'building' && (asset.config as BuildingConfig).subtype === 'turret') ||
    Boolean(asset && asset.category === 'mechanoid' && (asset.config as MechanoidConfig).hasTurretOverlay);
  const canDragWeaponAngle = Boolean(asset && asset.category === 'weapon');

  const getCurrentTurretOffset = (): [number, number] => {
    if (!asset) return [0, 0];
    if (asset.category === 'building') {
      const cfg = asset.config as BuildingConfig;
      return cfg.turret?.turretTopOffset ?? [0, 0];
    }
    if (asset.category === 'mechanoid') {
      const cfg = asset.config as MechanoidConfig;
      const key =
        previewDirection === 'north'
          ? 'dataNorth'
          : previewDirection === 'east'
            ? 'dataEast'
            : previewDirection === 'west'
              ? 'dataWest'
              : 'dataSouth';
      const vec3 = cfg.turretDrawData?.[key]?.offset ?? [0, 0, 0];
      return [vec3[0], vec3[2]];
    }
    return [0, 0];
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 328;
    const H = 312;
    canvas.width = W;
    canvas.height = H;
    drawBackground(ctx, W, H, previewBg);

    if (!asset) return;

    const tilePx = 110 * previewZoom;

    const drawSingleView = (
      dir: Direction,
      vx: number,
      vy: number,
      vw: number,
      vh: number,
      scaleFactor: number,
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(vx, vy, vw, vh);
      ctx.clip();

      const cx = vx + vw / 2;
      const cy = vy + vh / 2;
      const cell = tilePx * scaleFactor;

      // 1-Tile or WxH Grid Reference
      if (showTileGrid) {
        let cols = 1;
        let rows = 1;
        if (asset.category === 'building') {
          const b = asset.config as BuildingConfig;
          cols = b.size[0];
          rows = b.size[1];
        }
        const gridW = cols * cell;
        const gridH = rows * cell;
        ctx.strokeStyle = 'rgba(34, 184, 160, 0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(cx - gridW / 2, cy - gridH / 2, gridW, gridH);
        ctx.setLineDash([]);
        // Center crosshair
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy);
        ctx.lineTo(cx + 10, cy);
        ctx.moveTo(cx, cy - 10);
        ctx.lineTo(cx, cy + 10);
        ctx.stroke();
      }

      // Apparel colonist body silhouette helper (adapts to selected BodyType!)
      if (showBodySilhouette && asset.category === 'apparel') {
        drawBodyTypeSilhouette(ctx, cx, cy, cell, previewBodyType);
      }

      // Weapon colonist hand silhouette helper
      if (showBodySilhouette && asset.category === 'weapon') {
        ctx.fillStyle = 'rgba(147, 167, 186, 0.16)';
        ctx.beginPath();
        ctx.arc(cx - cell * 0.24, cy + cell * 0.08, cell * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }

      // Determine drawSize multiplier
      let drawW = 1;
      let drawH = 1;
      if (asset.category === 'weapon') {
        const s = (asset.config as WeaponConfig).drawSize;
        drawW = s;
        drawH = s;
      } else if (asset.category === 'building') {
        const ds = (asset.config as BuildingConfig).drawSize;
        drawW = ds[0];
        drawH = ds[1];
      } else if (asset.category === 'mechanoid') {
        const stages = (asset.config as MechanoidConfig).lifeStages;
        const s = stages[previewStageIndex]?.drawSize ?? stages[0]?.drawSize ?? 1.4;
        drawW = s;
        drawH = s;
      } else if (asset.category === 'animal') {
        const stages = (asset.config as AnimalConfig).lifeStages;
        const s = stages[previewStageIndex]?.drawSize ?? 1.4;
        drawW = s;
        drawH = s;
      } else if (asset.category === 'apparel') {
        drawW = 1.25;
        drawH = 1.25;
      }

      // Onion skin (semi-transparent South view behind East/North/West)
      if (showOnionSkin && dir !== 'south' && !previewFourUp) {
        const southPair = getSlotPairForDirection(asset, 'south', modPrefix, previewBodyType, previewStageIndex);
        const southBuf = southPair.baseSlot
          ? resolveSlotPixelBuffer(asset, southPair.baseSlot.id, sheets, modPrefix)
          : null;
        if (southBuf) {
          const tmpS = document.createElement('canvas');
          drawPixelBufferToCanvas(tmpS, southBuf);
          ctx.save();
          ctx.globalAlpha = 0.28;
          ctx.drawImage(tmpS, cx - (cell * drawW) / 2, cy - (cell * drawH) / 2, cell * drawW, cell * drawH);
          ctx.restore();
        }
      }

      const { baseSlot, maskSlot, turretSlot } = getSlotPairForDirection(
        asset,
        dir,
        modPrefix,
        previewBodyType,
        previewStageIndex,
      );
      const baseBuf = baseSlot ? resolveSlotPixelBuffer(asset, baseSlot.id, sheets, modPrefix) : null;
      const maskBuf = maskSlot ? resolveSlotPixelBuffer(asset, maskSlot.id, sheets, modPrefix) : null;

      if (baseBuf) {
        const spriteCanvas = renderSpriteToOffscreen(asset, baseBuf, maskBuf, showMaskOverlay);
        const rw = cell * drawW;
        const rh = cell * drawH;
        ctx.save();
        ctx.translate(cx, cy);
        if (asset.category === 'weapon') {
          const deg = (asset.config as WeaponConfig).equippedAngleOffset;
          ctx.rotate((deg * Math.PI) / 180);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(spriteCanvas, -rw / 2, -rh / 2, rw, rh);
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(147, 167, 186, 0.72)';
        ctx.font = '500 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('待映射贴图', cx, cy + 4);
      }

      // Composite Turret Overlay with live offset handle!
      if (canDragTurret && turretSlot) {
        const turretBuf = resolveSlotPixelBuffer(asset, turretSlot.id, sheets, modPrefix);
        if (turretBuf) {
          const tCanvas = document.createElement('canvas');
          drawPixelBufferToCanvas(tCanvas, turretBuf);
          const [ox, oz] = getCurrentTurretOffset();
          const tDrawSize =
            asset.category === 'building'
              ? ((asset.config as BuildingConfig).turret?.turretTopDrawSize ?? 1.4)
              : 1.1;
          const tw = cell * tDrawSize;
          const th = cell * tDrawSize;
          const tx = cx + ox * cell;
          const ty = cy - oz * cell;
          ctx.drawImage(tCanvas, tx - tw / 2, ty - th / 2, tw, th);

          // Draw subtle interactive pivot handle in single view
          if (!previewFourUp) {
            ctx.strokeStyle = '#22b8a0';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(tx, ty, 6, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      if (previewFourUp) {
        ctx.fillStyle = 'rgba(11, 17, 23, 0.78)';
        ctx.fillRect(vx + 6, vy + 6, 36, 20);
        ctx.fillStyle = '#edf3f7';
        ctx.font = '600 12px Inter, sans-serif';
        ctx.textAlign = 'left';
        const label = DIRS.find((d) => d.id === dir)?.label ?? dir;
        ctx.fillText(label, vx + 16, vy + 20);
      }

      ctx.restore();
    };

    if (previewFourUp) {
      const halfW = W / 2;
      const halfH = H / 2;
      drawSingleView('south', 0, 0, halfW, halfH, 0.56);
      drawSingleView('east', halfW, 0, halfW, halfH, 0.56);
      drawSingleView('north', 0, halfH, halfW, halfH, 0.56);
      drawSingleView('west', halfW, halfH, halfW, halfH, 0.56);
      ctx.strokeStyle = '#233243';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(halfW, 0);
      ctx.lineTo(halfW, H);
      ctx.moveTo(0, halfH);
      ctx.lineTo(W, halfH);
      ctx.stroke();
    } else {
      drawSingleView(previewDirection, 0, 0, W, H, 1);
    }
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!asset || previewFourUp) return;
    if (!canDragTurret && !canDragWeaponAngle) return;
    const [ox, oz] = getCurrentTurretOffset();
    const angle = asset.category === 'weapon' ? (asset.config as WeaponConfig).equippedAngleOffset : 0;
    dragStartRef.current = { x: e.clientX, y: e.clientY, initX: ox, initZ: oz, initAngle: angle };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging || !dragStartRef.current || !asset) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const tilePx = 110 * previewZoom;

    if (canDragTurret) {
      const nx = Number((dragStartRef.current.initX + dx / tilePx).toFixed(2));
      const nz = Number((dragStartRef.current.initZ - dy / tilePx).toFixed(2));
      if (asset.category === 'building') {
        const cfg = asset.config as BuildingConfig;
        if (cfg.turret) {
          updateAssetConfig(asset.id, {
            turret: { ...cfg.turret, turretTopOffset: [nx, nz] },
          });
        }
      } else if (asset.category === 'mechanoid') {
        const cfg = asset.config as MechanoidConfig;
        const key =
          previewDirection === 'north'
            ? 'dataNorth'
            : previewDirection === 'east'
              ? 'dataEast'
              : previewDirection === 'west'
                ? 'dataWest'
                : 'dataSouth';
        updateAssetConfig(asset.id, {
          turretDrawData: {
            ...cfg.turretDrawData,
            [key]: { ...(cfg.turretDrawData?.[key] ?? {}), offset: [nx, 0, nz] },
          },
        });
      }
    } else if (canDragWeaponAngle) {
      const nextAngle = Math.round(dragStartRef.current.initAngle + dx * 0.8);
      updateAssetConfig(asset.id, { equippedAngleOffset: nextAngle });
    }
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const [curOx, curOz] = getCurrentTurretOffset();

  return (
    <aside className="preview-dock">
      <div className="section-header">
        <h2>游戏近似预览</h2>
        <div className="segmented">
          <button
            type="button"
            className={!previewFourUp ? 'active' : ''}
            onClick={() => previewFourUp && toggleOption('previewFourUp')}
          >
            单向
          </button>
          <button
            type="button"
            className={previewFourUp ? 'active' : ''}
            onClick={() => !previewFourUp && toggleOption('previewFourUp')}
          >
            四向
          </button>
        </div>
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div className="segmented" aria-label="预览朝向">
            {DIRS.map((d) => (
              <button
                key={d.id}
                type="button"
                className={previewDirection === d.id && !previewFourUp ? 'active' : ''}
                onClick={() => {
                  if (previewFourUp) toggleOption('previewFourUp');
                  setPreviewDirection(d.id);
                }}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="segmented" aria-label="画布底色">
            {BGS.map((b) => (
              <button
                key={b.id}
                type="button"
                className={previewBg === b.id ? 'active' : ''}
                onClick={() => setPreviewBg(b.id)}
                style={{ padding: '4px 7px' }}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {/* Contextual BodyType / LifeStage selector */}
        {asset?.category === 'apparel' &&
          ((asset.config as ApparelConfig).subtype === 'clothing' ||
            (asset.config as ApparelConfig).subtype === 'armor') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="field-hint" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>体型预览</span>
              <select
                aria-label="预览服装体型"
                value={previewBodyType}
                onChange={(e) => setPreviewBodyType(e.target.value as BodyType)}
                style={{ flex: 1, padding: '5px 26px 5px 8px', fontSize: 13 }}
              >
                {RIMWORLD_1_7_CONSTANTS.bodyTypes.map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>
          )}

        {asset?.category === 'animal' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="field-hint" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>生命阶段</span>
            <select
              aria-label="预览动物生命阶段"
              value={previewStageIndex}
              onChange={(e) => setPreviewStageIndex(Number(e.target.value))}
              style={{ flex: 1, padding: '5px 26px 5px 8px', fontSize: 13 }}
            >
              {(asset.config as AnimalConfig).lifeStages.map((st, idx) => (
                <option key={idx} value={idx}>
                  阶段 {idx + 1} · {st.def} (drawSize {st.drawSize})
                </option>
              ))}
            </select>
          </div>
        )}

        {asset?.category === 'mechanoid' && (asset.config as MechanoidConfig).lifeStages.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="field-hint" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>机械阶段</span>
            <select
              aria-label="预览机械体阶段"
              value={previewStageIndex}
              onChange={(e) => setPreviewStageIndex(Number(e.target.value))}
              style={{ flex: 1, padding: '5px 26px 5px 8px', fontSize: 13 }}
            >
              {(asset.config as MechanoidConfig).lifeStages.map((st, idx) => (
                <option key={idx} value={idx}>
                  阶段 {idx + 1} · {st.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div
          style={{
            borderRadius: 6,
            overflow: 'hidden',
            border: '1px solid var(--border-strong)',
            position: 'relative',
            background: '#0b1117',
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              display: 'block',
              width: '100%',
              height: 'auto',
              cursor: !previewFourUp && (canDragTurret || canDragWeaponAngle) ? 'grab' : 'default',
            }}
          />
        </div>

        {!previewFourUp && canDragTurret && (
          <div
            className="field-hint"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              background: 'var(--bg-canvas)',
              borderRadius: 6,
              border: '1px solid var(--border-hairline)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Move size={14} color="var(--accent)" />
              画布可拖动炮塔挂点
            </span>
            <span className="mono" style={{ color: 'var(--text-primary)' }}>
              ({curOx}, {curOz})
            </span>
          </div>
        )}

        {!previewFourUp && canDragWeaponAngle && asset && (
          <div
            className="field-hint"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              background: 'var(--bg-canvas)',
              borderRadius: 6,
              border: '1px solid var(--border-hairline)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Move size={14} color="var(--accent)" />
              水平拖动画布调节持枪倾角
            </span>
            <span className="mono" style={{ color: 'var(--text-primary)' }}>
              {(asset.config as WeaponConfig).equippedAngleOffset}°
            </span>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="field-hint" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>缩放</span>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.05}
            value={previewZoom}
            onChange={(e) => setPreviewZoom(Number(e.target.value))}
          />
          <span className="mono" style={{ width: 46, textAlign: 'right', fontSize: 13 }}>
            {Math.round(previewZoom * 100)}%
          </span>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: 4 }}
            title="重置为 100%"
            onClick={() => setPreviewZoom(1)}
          >
            <RotateCcw size={14} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={showTileGrid} onChange={() => toggleOption('showTileGrid')} />
            <Grid3X3 size={13} />
            <span>1 格参考网</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={showOnionSkin} onChange={() => toggleOption('showOnionSkin')} />
            <span>南向洋葱皮</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={showMaskOverlay} onChange={() => toggleOption('showMaskOverlay')} />
            <span>查看 _m 遮罩</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={showBodySilhouette}
              onChange={() => toggleOption('showBodySilhouette')}
            />
            <span>人物参考轮廓</span>
          </label>
        </div>

        <div className="divider" style={{ margin: '6px 0' }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ fontSize: 14 }}>静态体检摘要</strong>
            <button type="button" className="btn-ghost" style={{ padding: '3px 6px' }} onClick={() => setActiveTab('export')}>
              查看全部
            </button>
          </div>
          <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>
            <span style={{ color: summary.errors > 0 ? 'var(--danger)' : 'var(--ok)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {summary.errors > 0 ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              {summary.errors} 错误
            </span>
            <span style={{ color: summary.warnings > 0 ? 'var(--warn)' : 'var(--text-muted)' }}>
              {summary.warnings} 警告
            </span>
          </div>
          {findings.slice(0, 3).map((f, idx) => (
            <div key={idx} className={`finding-row ${f.level}`} style={{ padding: '7px 10px', fontSize: 13 }}>
              <span>
                <strong>[{f.code}]</strong> {f.message}
              </span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
