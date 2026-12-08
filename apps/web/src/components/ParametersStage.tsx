import { Plus, Trash2 } from 'lucide-react';
import {
  MATERIAL_SWATCH_PRESETS,
  RIMWORLD_1_7_CONSTANTS,
  type AnimalConfig,
  type ApparelConfig,
  type BodyType,
  type BuildingConfig,
  type GraphicClass,
  type ItemConfig,
  type MechanoidConfig,
  type RGBColor,
  type ShaderType,
  type WeaponConfig,
} from '@mechforge/rimworld-core';
import { useStudioStore } from '../store/studioStore';

function rgbToHex(rgb: RGBColor): string {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

function hexToRgb(hex: string): RGBColor {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

export function ParametersStage() {
  const project = useStudioStore((s) => s.project);
  const selectedAssetId = useStudioStore((s) => s.selectedAssetId);
  const updateAsset = useStudioStore((s) => s.updateAsset);
  const updateAssetConfig = useStudioStore((s) => s.updateAssetConfig);

  const asset = project.assets.find((a) => a.id === selectedAssetId);
  if (!asset) return null;

  const hasTrailingDigit = /\d$/.test(asset.defName);

  const toggleInList = (list: string[], value: string) =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '18px 22px' }}>
      <div style={{ maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Common Identity & Appearance Header */}
        <section>
          <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>基础定义与着色配置</h2>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="asset-defname">DefName（英文唯一标识，不能以数字结尾）</label>
              <input
                id="asset-defname"
                type="text"
                className="mono"
                value={asset.defName}
                onChange={(e) => updateAsset(asset.id, { defName: e.target.value })}
                style={hasTrailingDigit ? { borderColor: 'var(--danger)' } : undefined}
              />
              {hasTrailingDigit && (
                <span style={{ fontSize: 13, color: 'var(--danger)' }}>
                  RimWorld 1.7 禁止 ThingDef 以数字结尾，请添加字母后缀（如 _A）。
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor="asset-label">游戏内显示名称</label>
              <input
                id="asset-label"
                type="text"
                value={asset.label}
                onChange={(e) => updateAsset(asset.id, { label: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="asset-graphic">图形类 GraphicClass</label>
              <select
                id="asset-graphic"
                value={asset.graphicClass}
                onChange={(e) => updateAsset(asset.id, { graphicClass: e.target.value as GraphicClass })}
              >
                {RIMWORLD_1_7_CONSTANTS.graphicClasses.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="asset-shader">着色器 ShaderType</label>
              <select
                id="asset-shader"
                value={asset.shaderType}
                onChange={(e) => updateAsset(asset.id, { shaderType: e.target.value as ShaderType })}
              >
                {RIMWORLD_1_7_CONSTANTS.shaderTypes.map((sh) => (
                  <option key={sh} value={sh}>
                    {sh}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="asset-desc">游戏内物品/生物描述</label>
            <textarea
              id="asset-desc"
              rows={2}
              value={asset.description}
              onChange={(e) => updateAsset(asset.id, { description: e.target.value })}
            />
          </div>

          {/* Primary & Secondary Color + Material Swatches */}
          <div className="form-grid-2" style={{ marginTop: 12 }}>
            <div className="field">
              <label>主色 color（对应 Mask 红通道）</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="color"
                  value={rgbToHex(asset.color)}
                  onChange={(e) => updateAsset(asset.id, { color: hexToRgb(e.target.value) })}
                />
                <span className="mono" style={{ fontSize: 13 }}>
                  ({asset.color.join(', ')})
                </span>
              </div>
              <div className="swatch-row" style={{ marginTop: 4 }}>
                {MATERIAL_SWATCH_PRESETS.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    className="swatch-btn"
                    title={sw.label}
                    style={{ background: rgbToHex(sw.rgb) }}
                    onClick={() => updateAsset(asset.id, { color: sw.rgb })}
                  />
                ))}
              </div>
            </div>

            <div className="field">
              <label>副色 colorTwo（对应 Mask 绿通道）</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="color"
                  value={rgbToHex(asset.colorTwo)}
                  onChange={(e) => updateAsset(asset.id, { colorTwo: hexToRgb(e.target.value) })}
                />
                <span className="mono" style={{ fontSize: 13 }}>
                  ({asset.colorTwo.join(', ')})
                </span>
              </div>
              <div className="swatch-row" style={{ marginTop: 4 }}>
                {MATERIAL_SWATCH_PRESETS.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    className="swatch-btn"
                    title={sw.label}
                    style={{ background: rgbToHex(sw.rgb) }}
                    onClick={() => updateAsset(asset.id, { colorTwo: sw.rgb })}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="divider" />

        {/* Category-specific fields */}
        {asset.category === 'weapon' && <WeaponForm assetId={asset.id} cfg={asset.config as WeaponConfig} onChange={updateAssetConfig} />}
        {asset.category === 'apparel' && <ApparelForm assetId={asset.id} cfg={asset.config as ApparelConfig} onChange={updateAssetConfig} toggleInList={toggleInList} />}
        {asset.category === 'building' && (
          <BuildingForm
            assetId={asset.id}
            cfg={asset.config as BuildingConfig}
            onChange={updateAssetConfig}
            onGraphicChange={(gc) => updateAsset(asset.id, { graphicClass: gc })}
          />
        )}
        {asset.category === 'mechanoid' && <MechanoidForm assetId={asset.id} cfg={asset.config as MechanoidConfig} onChange={updateAssetConfig} toggleInList={toggleInList} />}
        {asset.category === 'animal' && <AnimalForm assetId={asset.id} cfg={asset.config as AnimalConfig} onChange={updateAssetConfig} />}
        {asset.category === 'item' && (
          <ItemForm
            assetId={asset.id}
            cfg={asset.config as ItemConfig}
            onChange={updateAssetConfig}
            onGraphicChange={(gc) => updateAsset(asset.id, { graphicClass: gc })}
          />
        )}
      </div>
    </div>
  );
}

function WeaponForm({
  assetId,
  cfg,
  onChange,
}: {
  assetId: string;
  cfg: WeaponConfig;
  onChange: (id: string, patch: Record<string, unknown>) => void;
}) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>武器战斗与制造参数</h2>
      <div className="form-grid-2">
        <div className="field">
          <label>武器类型</label>
          <select
            value={cfg.subtype}
            onChange={(e) => {
              const sub = e.target.value as WeaponConfig['subtype'];
              const parent =
                sub === 'ranged'
                  ? 'BaseHumanMakeableGun'
                  : sub === 'melee_sharp'
                    ? 'BaseMeleeWeapon_Sharp_Quality'
                    : 'BaseMeleeWeapon_Blunt_Quality';
              onChange(assetId, { subtype: sub, parentName: parent });
            }}
          >
            <option value="ranged">远程枪械 (BaseHumanMakeableGun)</option>
            <option value="melee_sharp">近战锐器 (BaseMeleeWeapon_Sharp_Quality)</option>
            <option value="melee_blunt">近战钝器 (BaseMeleeWeapon_Blunt_Quality)</option>
          </select>
        </div>

        <div className="field">
          <label>手持倾角 equippedAngleOffset (°)</label>
          <input
            type="number"
            value={cfg.equippedAngleOffset}
            onChange={(e) => onChange(assetId, { equippedAngleOffset: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>绘制缩放 drawSize</label>
          <input
            type="number"
            step="0.05"
            min="0.2"
            value={cfg.drawSize}
            onChange={(e) => onChange(assetId, { drawSize: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>质量 Mass (kg)</label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={cfg.mass}
            onChange={(e) => onChange(assetId, { mass: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>制作工作量 WorkToMake</label>
          <input
            type="number"
            step="500"
            min="100"
            value={cfg.workToMake}
            onChange={(e) => onChange(assetId, { workToMake: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>前置研究</label>
          <select
            value={cfg.researchPrerequisite ?? ''}
            onChange={(e) => onChange(assetId, { researchPrerequisite: e.target.value || undefined })}
          >
            {RIMWORLD_1_7_CONSTANTS.researchProjects.map((r) => (
              <option key={r} value={r}>
                {r || '无前置研究'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {cfg.subtype === 'ranged' && cfg.ranged && (
        <>
          <div className="divider" style={{ margin: '6px 0' }} />
          <h3 style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>远程弹道与弹丸（BaseBullet）</h3>
          <div className="form-grid-2">
            <div className="field">
              <label>射程 Range</label>
              <input
                type="number"
                step="0.5"
                value={cfg.ranged.range}
                onChange={(e) => onChange(assetId, { ranged: { ...cfg.ranged, range: Number(e.target.value) } })}
              />
            </div>
            <div className="field">
              <label>单发伤害 Damage</label>
              <input
                type="number"
                value={cfg.ranged.damageAmount}
                onChange={(e) =>
                  onChange(assetId, { ranged: { ...cfg.ranged, damageAmount: Number(e.target.value) } })
                }
              />
            </div>
            <div className="field">
              <label>穿甲 ArmorPenetration (0–1)</label>
              <input
                type="number"
                step="0.05"
                value={cfg.ranged.armorPenetration}
                onChange={(e) =>
                  onChange(assetId, { ranged: { ...cfg.ranged, armorPenetration: Number(e.target.value) } })
                }
              />
            </div>
            <div className="field">
              <label>连发数 BurstShotCount</label>
              <input
                type="number"
                min="1"
                value={cfg.ranged.burstShotCount}
                onChange={(e) =>
                  onChange(assetId, { ranged: { ...cfg.ranged, burstShotCount: Number(e.target.value) } })
                }
              />
            </div>
            <div className="field">
              <label>预热时间 Warmup (s)</label>
              <input
                type="number"
                step="0.1"
                value={cfg.ranged.warmupTime}
                onChange={(e) =>
                  onChange(assetId, { ranged: { ...cfg.ranged, warmupTime: Number(e.target.value) } })
                }
              />
            </div>
            <div className="field">
              <label>冷却时间 Cooldown (s)</label>
              <input
                type="number"
                step="0.1"
                value={cfg.ranged.cooldownTime}
                onChange={(e) =>
                  onChange(assetId, { ranged: { ...cfg.ranged, cooldownTime: Number(e.target.value) } })
                }
              />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={cfg.ranged.hasCustomProjectileTexture}
              onChange={(e) =>
                onChange(assetId, {
                  ranged: { ...cfg.ranged, hasCustomProjectileTexture: e.target.checked },
                })
              }
            />
            <span>启用自定义弹丸贴图槽位（可在切图台映射独立子弹/光束贴图）</span>
          </label>
        </>
      )}
    </section>
  );
}

function ApparelForm({
  assetId,
  cfg,
  onChange,
  toggleInList,
}: {
  assetId: string;
  cfg: ApparelConfig;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  toggleInList: (list: string[], value: string) => string[];
}) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>服装防护与多体型配置</h2>
      <div className="form-grid-2">
        <div className="field">
          <label>服装子类型</label>
          <select
            value={cfg.subtype}
            onChange={(e) => {
              const sub = e.target.value as ApparelConfig['subtype'];
              const parent =
                sub === 'clothing'
                  ? 'ApparelMakeableBase'
                  : sub === 'armor'
                    ? 'ArmorMachineableBase'
                    : sub === 'hat'
                      ? 'HatMakeableBase'
                      : 'ApparelNoQualityBase';
              const layers =
                sub === 'hat'
                  ? ['Overhead']
                  : sub === 'utility'
                    ? ['Belt']
                    : sub === 'clothing'
                      ? ['OnSkin']
                      : ['Middle', 'Shell'];
              const bodyPartGroups =
                sub === 'hat'
                  ? ['FullHead']
                  : sub === 'utility'
                    ? ['Waist']
                    : ['Torso', 'Shoulders', 'Arms'];
              onChange(assetId, {
                subtype: sub,
                parentName: parent,
                layers,
                bodyPartGroups,
                renderUtilityAsPack: sub === 'utility',
              });
            }}
          >
            <option value="clothing">常规衣物 (ApparelMakeableBase)</option>
            <option value="armor">工业/机械护甲 (ArmorMachineableBase)</option>
            <option value="hat">头盔/帽饰 (HatMakeableBase)</option>
            <option value="utility">腰带/背包装备 (ApparelNoQualityBase)</option>
          </select>
        </div>

        <div className="field">
          <label>质量 Mass (kg)</label>
          <input
            type="number"
            step="0.1"
            value={cfg.mass}
            onChange={(e) => onChange(assetId, { mass: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>利器护甲 (0.5 = 50%)</label>
          <input
            type="number"
            step="0.05"
            value={cfg.armorSharp}
            onChange={(e) => onChange(assetId, { armorSharp: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>钝器护甲</label>
          <input
            type="number"
            step="0.05"
            value={cfg.armorBlunt}
            onChange={(e) => onChange(assetId, { armorBlunt: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>热能护甲</label>
          <input
            type="number"
            step="0.05"
            value={cfg.armorHeat}
            onChange={(e) => onChange(assetId, { armorHeat: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>御寒 / 隔热 (°C)</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <input
              type="number"
              value={cfg.insulationCold}
              onChange={(e) => onChange(assetId, { insulationCold: Number(e.target.value) })}
              title="Insulation_Cold"
            />
            <input
              type="number"
              value={cfg.insulationHeat}
              onChange={(e) => onChange(assetId, { insulationHeat: Number(e.target.value) })}
              title="Insulation_Heat"
            />
          </div>
        </div>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        <input
          type="checkbox"
          checked={cfg.useWornGraphicMask}
          onChange={(e) => onChange(assetId, { useWornGraphicMask: e.target.checked })}
        />
        <span>启用穿着遮罩（useWornGraphicMask，生成 _southm / _eastm / _northm 遮罩槽位）</span>
      </label>

      {(cfg.subtype === 'clothing' || cfg.subtype === 'armor') && (
        <div className="field">
          <label>启用的小人体型槽位（BodyType）</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {RIMWORLD_1_7_CONSTANTS.bodyTypes.map((bt: BodyType) => (
              <label key={bt} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={cfg.enabledBodyTypes.includes(bt)}
                  onChange={() =>
                    onChange(assetId, {
                      enabledBodyTypes: toggleInList(cfg.enabledBodyTypes, bt),
                    })
                  }
                />
                <span>{bt}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        <label>穿着层级（Layers）</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {RIMWORLD_1_7_CONSTANTS.apparelLayers.map((layer) => (
            <label key={layer} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={cfg.layers.includes(layer)}
                onChange={() => onChange(assetId, { layers: toggleInList(cfg.layers, layer) })}
              />
              <span>{layer}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="field">
        <label>防护身体部位组（BodyPartGroups）</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {RIMWORLD_1_7_CONSTANTS.bodyPartGroups.map((bp) => (
            <label key={bp} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={cfg.bodyPartGroups.includes(bp)}
                onChange={() => onChange(assetId, { bodyPartGroups: toggleInList(cfg.bodyPartGroups, bp) })}
              />
              <span>{bp}</span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}

function BuildingForm({
  assetId,
  cfg,
  onChange,
  onGraphicChange,
}: {
  assetId: string;
  cfg: BuildingConfig;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onGraphicChange: (gc: GraphicClass) => void;
}) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>建筑、占地与炮塔参数</h2>
      <div className="form-grid-2">
        <div className="field">
          <label>建筑子类型</label>
          <select
            value={cfg.subtype}
            onChange={(e) => {
              const sub = e.target.value as BuildingConfig['subtype'];
              const parent = sub === 'furniture' ? 'FurnitureBase' : 'BuildingBase';
              if (sub === 'linked') onGraphicChange('Graphic_Linked');
              else if (sub === 'turret') onGraphicChange('Graphic_Single');
              onChange(assetId, {
                subtype: sub,
                parentName: parent,
                rotatable: sub === 'linked' || sub === 'turret' ? false : cfg.rotatable,
                turret:
                  sub === 'turret'
                    ? cfg.turret ?? {
                        turretTopDrawSize: 1.5,
                        turretTopOffset: [0, 0.08],
                        range: 28.9,
                        warmupTime: 0.5,
                        cooldownTime: 3.8,
                        burstShotCount: 3,
                        damageAmount: 14,
                        armorPenetration: 0.22,
                        projectileSpeed: 74,
                      }
                    : undefined,
              });
            }}
          >
            <option value="building">通用建筑 (BuildingBase)</option>
            <option value="furniture">家具设施 (FurnitureBase)</option>
            <option value="production">生产工作台 (BuildingBase)</option>
            <option value="linked">连体墙/栅栏 (Graphic_Linked)</option>
            <option value="turret">防御炮塔 (Building_TurretGun)</option>
          </select>
        </div>

        <div className="field">
          <label>建造菜单分类</label>
          <select
            value={cfg.designationCategory}
            onChange={(e) => onChange(assetId, { designationCategory: e.target.value })}
          >
            {RIMWORLD_1_7_CONSTANTS.designationCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>占地格数 Size (宽 × 高)</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <input
              type="number"
              min="1"
              max="10"
              value={cfg.size[0]}
              onChange={(e) => onChange(assetId, { size: [Number(e.target.value), cfg.size[1]] })}
            />
            <input
              type="number"
              min="1"
              max="10"
              value={cfg.size[1]}
              onChange={(e) => onChange(assetId, { size: [cfg.size[0], Number(e.target.value)] })}
            />
          </div>
        </div>

        <div className="field">
          <label>贴图绘制尺寸 drawSize (宽 × 高)</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <input
              type="number"
              step="0.1"
              min="0.2"
              value={cfg.drawSize[0]}
              onChange={(e) => onChange(assetId, { drawSize: [Number(e.target.value), cfg.drawSize[1]] })}
            />
            <input
              type="number"
              step="0.1"
              min="0.2"
              value={cfg.drawSize[1]}
              onChange={(e) => onChange(assetId, { drawSize: [cfg.drawSize[0], Number(e.target.value)] })}
            />
          </div>
        </div>

        <div className="field">
          <label>耐久 MaxHitPoints</label>
          <input
            type="number"
            min="10"
            value={cfg.maxHitPoints}
            onChange={(e) => onChange(assetId, { maxHitPoints: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>耗电 Power (W，0 表示不耗电)</label>
          <input
            type="number"
            min="0"
            value={cfg.powerConsumption ?? 0}
            onChange={(e) => onChange(assetId, { powerConsumption: Number(e.target.value) })}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 18 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={cfg.rotatable}
            onChange={(e) => onChange(assetId, { rotatable: e.target.checked })}
          />
          <span>允许建造旋转（rotatable）</span>
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={cfg.hasCustomUiIcon}
            onChange={(e) => onChange(assetId, { hasCustomUiIcon: e.target.checked })}
          />
          <span>独立菜单图标槽位（uiIconPath）</span>
        </label>
      </div>

      {cfg.subtype === 'turret' && cfg.turret && (
        <>
          <div className="divider" style={{ margin: '6px 0' }} />
          <h3 style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
            炮塔顶层与火力（可在右侧预览画布直接拖拽炮管位置）
          </h3>
          <div className="form-grid-2">
            <div className="field">
              <label>炮管缩放 turretTopDrawSize</label>
              <input
                type="number"
                step="0.1"
                value={cfg.turret.turretTopDrawSize}
                onChange={(e) =>
                  onChange(assetId, {
                    turret: { ...cfg.turret, turretTopDrawSize: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>射程 Range / 伤害 Damage</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <input
                  type="number"
                  value={cfg.turret.range}
                  onChange={(e) =>
                    onChange(assetId, { turret: { ...cfg.turret, range: Number(e.target.value) } })
                  }
                />
                <input
                  type="number"
                  value={cfg.turret.damageAmount}
                  onChange={(e) =>
                    onChange(assetId, {
                      turret: { ...cfg.turret, damageAmount: Number(e.target.value) },
                    })
                  }
                />
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function MechanoidForm({
  assetId,
  cfg,
  onChange,
  toggleInList,
}: {
  assetId: string;
  cfg: MechanoidConfig;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  toggleInList: (list: string[], value: string) => string[];
}) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>机械体属性与原版 Biotech 孕育配方（零 DMS2 依赖）</h2>
      <div className="form-grid-2">
        <div className="field">
          <label>身体结构 BodyDef</label>
          <select
            value={cfg.bodyDef}
            onChange={(e) => onChange(assetId, { bodyDef: e.target.value })}
          >
            {RIMWORLD_1_7_CONSTANTS.mechanoidBodies.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>吨位级别 mechWeightClass</label>
          <select
            value={cfg.mechWeightClass}
            onChange={(e) => onChange(assetId, { mechWeightClass: e.target.value })}
          >
            <option value="Light">Light（轻型）</option>
            <option value="Medium">Medium（中型）</option>
            <option value="Heavy">Heavy（重型）</option>
            <option value="Ultraheavy">Ultraheavy（超重型）</option>
          </select>
        </div>

        <div className="field">
          <label>移动速度（格/秒）</label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={cfg.moveSpeed}
            onChange={(e) => onChange(assetId, { moveSpeed: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>带宽占用 BandwidthCost</label>
          <input
            type="number"
            min="1"
            value={cfg.bandwidthCost}
            onChange={(e) => onChange(assetId, { bandwidthCost: Number(e.target.value) })}
          />
        </div>

        <div className="field">
          <label>利器 / 钝器 / 热能护甲</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <input
              type="number"
              step="0.05"
              value={cfg.armorSharp}
              onChange={(e) => onChange(assetId, { armorSharp: Number(e.target.value) })}
              title="Sharp"
            />
            <input
              type="number"
              step="0.05"
              value={cfg.armorBlunt}
              onChange={(e) => onChange(assetId, { armorBlunt: Number(e.target.value) })}
              title="Blunt"
            />
            <input
              type="number"
              step="0.05"
              value={cfg.armorHeat}
              onChange={(e) => onChange(assetId, { armorHeat: Number(e.target.value) })}
              title="Heat"
            />
          </div>
        </div>

        <div className="field">
          <label>生命倍率 / 体型 / 战力点数</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={cfg.baseHealthScale}
              onChange={(e) => onChange(assetId, { baseHealthScale: Number(e.target.value) })}
              title="HealthScale"
            />
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={cfg.baseBodySize}
              onChange={(e) => onChange(assetId, { baseBodySize: Number(e.target.value) })}
              title="BodySize"
            />
            <input
              type="number"
              min="10"
              value={cfg.combatPower}
              onChange={(e) => onChange(assetId, { combatPower: Number(e.target.value) })}
              title="CombatPower"
            />
          </div>
        </div>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        <input
          type="checkbox"
          checked={cfg.hasTurretOverlay}
          onChange={(e) => onChange(assetId, { hasTurretOverlay: e.target.checked })}
        />
        <span>启用炮塔/武装挂件层预览（支持在右侧画布拖动各朝向挂点 offset）</span>
      </label>

      <div className="field">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label>生命/涂装阶段（lifeStages，共 {cfg.lifeStages.length} 阶段）</label>
          <button
            type="button"
            onClick={() =>
              onChange(assetId, {
                lifeStages: [
                  ...cfg.lifeStages,
                  {
                    label: `战损阶段 ${cfg.lifeStages.length + 1}`,
                    drawSize: cfg.lifeStages[0]?.drawSize ?? 1.45,
                    color: [104, 94, 94],
                    colorTwo: [180, 140, 80],
                  },
                ],
              })
            }
          >
            <Plus size={14} />
            <span>添加生命阶段</span>
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {cfg.lifeStages.map((st, idx) => (
            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 36px', gap: 8 }}>
              <input
                type="text"
                value={st.label}
                onChange={(e) => {
                  const next = cfg.lifeStages.map((item, i) =>
                    i === idx ? { ...item, label: e.target.value } : item,
                  );
                  onChange(assetId, { lifeStages: next });
                }}
              />
              <input
                type="number"
                step="0.05"
                min="0.4"
                value={st.drawSize}
                title="drawSize"
                onChange={(e) => {
                  const next = cfg.lifeStages.map((item, i) =>
                    i === idx ? { ...item, drawSize: Number(e.target.value) } : item,
                  );
                  onChange(assetId, { lifeStages: next });
                }}
              />
              <button
                type="button"
                className="btn-ghost"
                disabled={cfg.lifeStages.length <= 1}
                style={{ padding: 6 }}
                onClick={() => {
                  const next = cfg.lifeStages.filter((_, i) => i !== idx);
                  onChange(assetId, { lifeStages: next });
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="field">
        <label>可执行工作类型（mechEnabledWorkTypes）</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {RIMWORLD_1_7_CONSTANTS.workTypes.map((w) => (
            <label key={w.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={cfg.enabledWorkTypes.includes(w.id)}
                onChange={() =>
                  onChange(assetId, { enabledWorkTypes: toggleInList(cfg.enabledWorkTypes, w.id) })
                }
              />
              <span>{w.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="divider" style={{ margin: '6px 0' }} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={cfg.gestation.enabled}
            onChange={(e) =>
              onChange(assetId, { gestation: { ...cfg.gestation, enabled: e.target.checked } })
            }
          />
          <span>生成原版机械孕育配方（BaseMechanoidRecipe）</span>
        </label>
      </div>

      {cfg.gestation.enabled && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="form-grid-2">
            <div className="field">
              <label>孕育舱设施</label>
              <select
                value={cfg.gestation.gestator}
                onChange={(e) =>
                  onChange(assetId, {
                    gestation: { ...cfg.gestation, gestator: e.target.value },
                  })
                }
              >
                <option value="MechGestator">标准孕育舱 (MechGestator)</option>
                <option value="LargeMechGestator">大型孕育舱 (LargeMechGestator)</option>
              </select>
            </div>
            <div className="field">
              <label>前置研究</label>
              <select
                value={cfg.gestation.researchPrerequisite}
                onChange={(e) =>
                  onChange(assetId, {
                    gestation: { ...cfg.gestation, researchPrerequisite: e.target.value },
                  })
                }
              >
                {RIMWORLD_1_7_CONSTANTS.researchProjects.map((r) => (
                  <option key={r} value={r}>
                    {r || '无前置研究'}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>孕育周期数 gestationCycles</label>
              <input
                type="number"
                min="1"
                value={cfg.gestation.gestationCycles}
                onChange={(e) =>
                  onChange(assetId, {
                    gestation: { ...cfg.gestation, gestationCycles: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>工作量 workAmount</label>
              <input
                type="number"
                step="100"
                min="100"
                value={cfg.gestation.workAmount}
                onChange={(e) =>
                  onChange(assetId, {
                    gestation: { ...cfg.gestation, workAmount: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>

          <div className="field">
            <label>孕育材料清单（支持增删改）</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {cfg.gestation.ingredients.map((ing, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 100px 36px', gap: 8 }}>
                  <select
                    value={ing.thingDef}
                    onChange={(e) => {
                      const next = cfg.gestation.ingredients.map((item, i) =>
                        i === idx ? { ...item, thingDef: e.target.value } : item,
                      );
                      onChange(assetId, { gestation: { ...cfg.gestation, ingredients: next } });
                    }}
                  >
                    {RIMWORLD_1_7_CONSTANTS.ingredients.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={ing.count}
                    onChange={(e) => {
                      const next = cfg.gestation.ingredients.map((item, i) =>
                        i === idx ? { ...item, count: Math.max(1, Number(e.target.value)) } : item,
                      );
                      onChange(assetId, { gestation: { ...cfg.gestation, ingredients: next } });
                    }}
                  />
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: 6 }}
                    onClick={() => {
                      const next = cfg.gestation.ingredients.filter((_, i) => i !== idx);
                      onChange(assetId, { gestation: { ...cfg.gestation, ingredients: next } });
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                style={{ alignSelf: 'flex-start' }}
                onClick={() =>
                  onChange(assetId, {
                    gestation: {
                      ...cfg.gestation,
                      ingredients: [...cfg.gestation.ingredients, { thingDef: 'Steel', count: 25 }],
                    },
                  })
                }
              >
                <Plus size={14} />
                <span>添加材料</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function AnimalForm({
  assetId,
  cfg,
  onChange,
}: {
  assetId: string;
  cfg: AnimalConfig;
  onChange: (id: string, patch: Record<string, unknown>) => void;
}) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>动物生态与生命阶段配置</h2>
      <div className="form-grid-2">
        <div className="field">
          <label>身体结构 BodyDef</label>
          <select value={cfg.bodyDef} onChange={(e) => onChange(assetId, { bodyDef: e.target.value })}>
            {RIMWORLD_1_7_CONSTANTS.animalBodies.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>移动速度 / 野性 (0–1)</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <input
              type="number"
              step="0.1"
              value={cfg.moveSpeed}
              onChange={(e) => onChange(assetId, { moveSpeed: Number(e.target.value) })}
            />
            <input
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={cfg.wildness}
              onChange={(e) => onChange(assetId, { wildness: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="field">
          <label>生命倍率 / 体型 / 寿命</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <input
              type="number"
              step="0.1"
              value={cfg.baseHealthScale}
              onChange={(e) => onChange(assetId, { baseHealthScale: Number(e.target.value) })}
            />
            <input
              type="number"
              step="0.1"
              value={cfg.baseBodySize}
              onChange={(e) => onChange(assetId, { baseBodySize: Number(e.target.value) })}
            />
            <input
              type="number"
              value={cfg.lifeExpectancy}
              onChange={(e) => onChange(assetId, { lifeExpectancy: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="field">
          <label>肉类名称</label>
          <input
            type="text"
            value={cfg.meatLabel}
            onChange={(e) => onChange(assetId, { meatLabel: e.target.value })}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 18 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={cfg.herdAnimal}
            onChange={(e) => onChange(assetId, { herdAnimal: e.target.checked })}
          />
          <span>群居动物 (herdAnimal)</span>
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={cfg.predator}
            onChange={(e) => onChange(assetId, { predator: e.target.checked })}
          />
          <span>掠食性 (predator)</span>
        </label>
      </div>

      <div className="field">
        <label>各生命阶段比例与雌雄异形贴图</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {cfg.lifeStages.map((st, idx) => (
            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '130px 90px 1fr', gap: 8, alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 13 }}>{st.def}</span>
              <input
                type="number"
                step="0.05"
                min="0.4"
                value={st.drawSize}
                title="drawSize"
                onChange={(e) => {
                  const next = cfg.lifeStages.map((item, i) =>
                    i === idx ? { ...item, drawSize: Number(e.target.value) } : item,
                  );
                  onChange(assetId, { lifeStages: next });
                }}
              />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={st.hasFemaleVariant}
                  onChange={(e) => {
                    const next = cfg.lifeStages.map((item, i) =>
                      i === idx ? { ...item, hasFemaleVariant: e.target.checked } : item,
                    );
                    onChange(assetId, { lifeStages: next });
                  }}
                />
                <span>启用独立雌性贴图 (femaleGraphicData)</span>
              </label>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ItemForm({
  assetId,
  cfg,
  onChange,
  onGraphicChange,
}: {
  assetId: string;
  cfg: ItemConfig;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onGraphicChange: (gc: GraphicClass) => void;
}) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>物品堆叠与经济属性</h2>
      <div className="form-grid-2">
        <div className="field">
          <label>物品贴图模式</label>
          <select
            value={cfg.subtype}
            onChange={(e) => {
              const sub = e.target.value as ItemConfig['subtype'];
              onGraphicChange(
                sub === 'resource_stack'
                  ? 'Graphic_StackCount'
                  : sub === 'random_variants'
                    ? 'Graphic_Random'
                    : 'Graphic_Single',
              );
              onChange(assetId, { subtype: sub });
            }}
          >
            <option value="resource_stack">堆叠多档外观 (Graphic_StackCount)</option>
            <option value="single_item">单图物品 (Graphic_Single)</option>
            <option value="random_variants">随机变体组 (Graphic_Random)</option>
          </select>
        </div>
        <div className="field">
          <label>堆叠上限 stackLimit</label>
          <input
            type="number"
            min="1"
            value={cfg.stackLimit}
            onChange={(e) => onChange(assetId, { stackLimit: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>单件质量 Mass (kg)</label>
          <input
            type="number"
            step="0.05"
            min="0.01"
            value={cfg.mass}
            onChange={(e) => onChange(assetId, { mass: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>市场价值 MarketValue</label>
          <input
            type="number"
            min="1"
            value={cfg.marketValue}
            onChange={(e) => onChange(assetId, { marketValue: Number(e.target.value) })}
          />
        </div>
      </div>
    </section>
  );
}
