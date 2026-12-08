import { XMLValidator } from 'fast-xml-parser';
import { RIMWORLD_1_7_CONSTANTS } from './catalog.js';
import { getTextureSlots } from './slots.js';
import type {
  AnimalConfig,
  ApparelConfig,
  BuildingConfig,
  ItemConfig,
  MechanoidConfig,
  ModAsset,
  ModProject,
  RenderedTextureAsset,
  ValidationFinding,
  WeaponConfig,
} from './types.js';

const PACKAGE_ID_RE = /^[a-zA-Z0-9]+(\.[a-zA-Z0-9_]+)+$/;
const DEF_NAME_RE = /^[A-Za-z][A-Za-z0-9_]{1,79}$/;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function isValidPngBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 24) return false;
  for (let i = 0; i < PNG_MAGIC.length; i++) {
    if (bytes[i] !== PNG_MAGIC[i]) return false;
  }
  return true;
}

export function isForbiddenPath(relPath: string): boolean {
  if (!relPath || relPath.startsWith('/') || relPath.includes('\\')) return true;
  const parts = relPath.split('/');
  return parts.some(
    (seg) =>
      seg === '' ||
      seg === '.' ||
      seg === '..' ||
      seg === '.DS_Store' ||
      seg.startsWith('._') ||
      seg.toLowerCase() === 'thumbs.db',
  );
}

function getModPrefix(project: ModProject): string {
  const parts = project.metadata.packageId.split('.');
  return parts[parts.length - 1] || 'MechForge';
}

export interface ValidateOptions {
  /** Optional rendered textures to verify binary integrity, dimensions, and exact completeness */
  renderedTextures?: RenderedTextureAsset[];
  /** Whether to require bound textures for all required slots (true for export, can be false for draft editing) */
  requireTextures?: boolean;
}

/**
 * Full V01–V08 static validator for RimWorld 1.7 Mod projects.
 */
export function validateProject(
  project: ModProject,
  options: ValidateOptions = {},
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  const requireTextures = options.requireTextures ?? true;
  const renderedMap = new Map<string, RenderedTextureAsset>();
  for (const tex of options.renderedTextures ?? []) {
    renderedMap.set(tex.relativePath.toLowerCase(), tex);
  }

  // V01: Mod metadata & 1.7 contract
  if (project.targetRimWorldVersion !== '1.7') {
    findings.push({
      code: 'V01',
      level: 'error',
      message: `目标 RimWorld 版本必须为 1.7，当前为 ${String(project.targetRimWorldVersion)}。`,
    });
  }
  if (!project.metadata.name.trim()) {
    findings.push({ code: 'V01', level: 'error', message: 'Mod 名称不能为空。' });
  }
  if (!project.metadata.author.trim()) {
    findings.push({ code: 'V01', level: 'error', message: 'Mod 作者不能为空。' });
  }
  if (!PACKAGE_ID_RE.test(project.metadata.packageId)) {
    findings.push({
      code: 'V01',
      level: 'error',
      message: `PackageId "${project.metadata.packageId}" 格式无效，应为类似 author.mymod 的点分英文标识。`,
    });
  }
  if (project.assets.length === 0) {
    findings.push({
      code: 'V01',
      level: 'error',
      message: '工程中至少需要 1 个 Mod 资产。',
    });
  }

  // V07: Preview image hygiene
  if (!project.metadata.hasPreviewImage) {
    findings.push({
      code: 'V07',
      level: 'warning',
      message: '尚未设置 Mod 封面图（About/Preview.png，推荐 640×360）。',
      suggestion: '可在“导出与封面”面板一键合成或上传封面图。',
    });
  }

  const seenDefNames = new Set<string>();
  const modPrefix = getModPrefix(project);

  for (const asset of project.assets) {
    // V02: defName legality & ThingDef trailing digit prohibition
    if (!DEF_NAME_RE.test(asset.defName)) {
      findings.push({
        code: 'V02',
        level: 'error',
        assetId: asset.id,
        message: `资产 "${asset.label}" 的 defName "${asset.defName}" 仅允许以英文字母开头，由字母/数字/下划线组成（2–80位）。`,
      });
    } else if (/\d$/.test(asset.defName)) {
      findings.push({
        code: 'V02',
        level: 'error',
        assetId: asset.id,
        message: `ThingDef "${asset.defName}" 不能以数字结尾（RimWorld 1.7 引擎规范限制）。`,
        suggestion: `建议改为 ${asset.defName}_A 或移除末尾数字。`,
      });
    }

    const defKey = `${asset.category}:${asset.defName}`;
    if (seenDefNames.has(asset.defName)) {
      findings.push({
        code: 'V02',
        level: 'error',
        assetId: asset.id,
        message: `存在重复的 defName "${asset.defName}"（${defKey}）。`,
      });
    }
    seenDefNames.add(asset.defName);

    // Custom XML syntax & RimWorld 1.7 breaking-change linter (V08 / V09)
    if (asset.customXmlOverride && asset.customXmlOverride.trim().length > 0) {
      const rawXml = asset.customXmlOverride;
      const xmlCheck = XMLValidator.validate(rawXml);
      if (xmlCheck !== true) {
        findings.push({
          code: 'V08',
          level: 'error',
          assetId: asset.id,
          message: `自定义 XML 语法错误（第 ${xmlCheck.err.line} 行）：${xmlCheck.err.msg}`,
        });
      } else {
        lintRimWorld17Xml(rawXml, asset, findings);
      }
    }

    // V05: Category numeric range checks
    validateCategoryNumbers(asset, findings);

    // V03 / V04 / V06 / V07: Texture slots completeness, mask & dimension hygiene
    const slots = getTextureSlots(asset, modPrefix);
    const groupDims = new Map<string, Set<string>>();

    for (const slot of slots) {
      if (isForbiddenPath(slot.relativeOutputPath)) {
        findings.push({
          code: 'V06',
          level: 'error',
          assetId: asset.id,
          message: `贴图输出路径非法或包含隐藏字符：${slot.relativeOutputPath}`,
        });
        continue;
      }

      const binding = asset.slots[slot.id];
      const rendered = renderedMap.get(slot.relativeOutputPath.toLowerCase());
      const hasBoundSource = Boolean(binding || rendered);

      // Explicit check for every required slot (fixes v0.1 Graphic_Multi missing south bypass bug!)
      if (slot.required && !hasBoundSource) {
        const isMask = slot.kind === 'mask';
        findings.push({
          code: isMask ? 'V04' : 'V03',
          level: requireTextures ? 'error' : 'warning',
          assetId: asset.id,
          message: `${asset.defName} 缺少必填${isMask ? '遮罩' : '贴图'}槽位：${slot.label}（${slot.relativeOutputPath}）。`,
          suggestion: isMask
            ? '可切换着色器为 Cutout，或在切图/遮罩面板为该方向分配 _m 遮罩图。'
            : '请在切图重映射面板中为该槽位绑定切片。',
        });
      }

      if (rendered) {
        if (!isValidPngBytes(rendered.pngBytes)) {
          findings.push({
            code: 'V06',
            level: 'error',
            assetId: asset.id,
            message: `贴图 "${rendered.relativePath}" 不是有效的 PNG 文件数据。`,
          });
        }
        if (rendered.width > 1024 || rendered.height > 1024) {
          findings.push({
            code: 'V07',
            level: 'warning',
            assetId: asset.id,
            message: `贴图 "${rendered.relativePath}" 分辨率 ${rendered.width}×${rendered.height} 超过建议上限 1024×1024，可能增加加载显存占用。`,
          });
        }
        const dimKey = `${rendered.width}x${rendered.height}`;
        if (!groupDims.has(slot.group)) groupDims.set(slot.group, new Set());
        groupDims.get(slot.group)!.add(dimKey);
      } else if (binding?.width && binding?.height) {
        const dimKey = `${binding.width}x${binding.height}`;
        if (!groupDims.has(slot.group)) groupDims.set(slot.group, new Set());
        groupDims.get(slot.group)!.add(dimKey);
      }
    }

    // Warn on mismatched resolutions within same directional group
    for (const [group, dims] of groupDims.entries()) {
      if (dims.size > 1) {
        findings.push({
          code: 'V07',
          level: 'warning',
          assetId: asset.id,
          message: `${asset.defName} 的 "${group}" 存在多种不一致分辨率（${[...dims].join(', ')}），转向时可能发生大小跳动。`,
          suggestion: '建议在规范化面板中开启统一画布尺寸（如 256×256）。',
        });
      }
    }

    // V08: Apparel partial bodyType hint
    if (asset.category === 'apparel') {
      const cfg = asset.config as ApparelConfig;
      if (
        (cfg.subtype === 'clothing' || cfg.subtype === 'armor') &&
        cfg.enabledBodyTypes.length < RIMWORLD_1_7_CONSTANTS.bodyTypes.length
      ) {
        const missing = RIMWORLD_1_7_CONSTANTS.bodyTypes.filter(
          (bt) => !cfg.enabledBodyTypes.includes(bt),
        );
        findings.push({
          code: 'V08',
          level: 'warning',
          assetId: asset.id,
          message: `服装 "${asset.defName}" 未启用全部 5 种体型（缺少：${missing.join(', ')}），对应体型小人穿着时可能缺失贴图。`,
          suggestion: '可使用“一键复用到其他体型”功能快速补全。',
        });
      }
    }
  }

  // Verify any extra rendered textures for path hygiene
  for (const tex of options.renderedTextures ?? []) {
    if (isForbiddenPath(tex.relativePath)) {
      findings.push({
        code: 'V06',
        level: 'error',
        message: `待导出贴图路径非法：${tex.relativePath}`,
      });
    }
  }

  return findings;
}

function lintRimWorld17Xml(rawXml: string, asset: ModAsset, findings: ValidationFinding[]): void {
  // V09a: RimWorld 1.6+ / 1.7 moved <wildness> out of <race> into <statBases><Wildness>
  if (/<race>[\s\S]*?<wildness>[\s\S]*?<\/race>/i.test(rawXml)) {
    findings.push({
      code: 'V09',
      level: 'error',
      assetId: asset.id,
      message: `${asset.defName}: 检测到已废弃的 <race><wildness>（RimWorld 1.6+/1.7 会报红字错误）。`,
      suggestion: '请移至 <statBases><Wildness>...</Wildness></statBases>（注意首字母大写 W）。',
    });
  }
  // V09b: <equippedAngleOffset> must be a direct child of <ThingDef>, not inside <graphicData>
  if (/<graphicData>[\s\S]*?<equippedAngleOffset>[\s\S]*?<\/graphicData>/i.test(rawXml)) {
    findings.push({
      code: 'V09',
      level: 'error',
      assetId: asset.id,
      message: `${asset.defName}: <equippedAngleOffset> 错放在 <graphicData> 内部。`,
      suggestion: '请将其移出 <graphicData>，作为 <ThingDef> 的直接子节点。',
    });
  }
  // V09c: RimWorld multi-direction mask filename suffix typo check (_south_m -> _southm)
  if (/_(south|east|north|west)_m\b/i.test(rawXml)) {
    findings.push({
      code: 'V09',
      level: 'warning',
      assetId: asset.id,
      message: `${asset.defName}: 检测到 _south_m 等带多余下划线的遮罩路径，RimWorld 规范应为 _southm。`,
    });
  }
}

function validateCategoryNumbers(asset: ModAsset, findings: ValidationFinding[]): void {
  const pushPosError = (field: string, value: number) => {
    if (!Number.isFinite(value) || value <= 0) {
      findings.push({
        code: 'V05',
        level: 'error',
        assetId: asset.id,
        message: `${asset.defName}: 字段 ${field} 必须为正数（当前值：${value}）。`,
      });
    }
  };

  switch (asset.category) {
    case 'weapon': {
      const cfg = asset.config as WeaponConfig;
      pushPosError('mass', cfg.mass);
      pushPosError('drawSize', cfg.drawSize);
      if (cfg.subtype === 'ranged' && cfg.ranged) {
        pushPosError('range', cfg.ranged.range);
        pushPosError('damageAmount', cfg.ranged.damageAmount);
        pushPosError('projectileSpeed', cfg.ranged.projectileSpeed);
      }
      break;
    }
    case 'apparel': {
      const cfg = asset.config as ApparelConfig;
      pushPosError('mass', cfg.mass);
      if (cfg.layers.length === 0) {
        findings.push({
          code: 'V05',
          level: 'error',
          assetId: asset.id,
          message: `${asset.defName}: 服装至少需要选择一个穿着层级（layers）。`,
        });
      }
      if (cfg.bodyPartGroups.length === 0) {
        findings.push({
          code: 'V05',
          level: 'error',
          assetId: asset.id,
          message: `${asset.defName}: 服装至少需要选择一个覆盖部位（bodyPartGroups）。`,
        });
      }
      break;
    }
    case 'building': {
      const cfg = asset.config as BuildingConfig;
      pushPosError('maxHitPoints', cfg.maxHitPoints);
      if (!Number.isInteger(cfg.size[0]) || cfg.size[0] < 1 || !Number.isInteger(cfg.size[1]) || cfg.size[1] < 1) {
        findings.push({
          code: 'V05',
          level: 'error',
          assetId: asset.id,
          message: `${asset.defName}: 建筑占地格数 size 必须为正整数。`,
        });
      }
      break;
    }
    case 'mechanoid': {
      const cfg = asset.config as MechanoidConfig;
      pushPosError('moveSpeed', cfg.moveSpeed);
      pushPosError('baseHealthScale', cfg.baseHealthScale);
      pushPosError('baseBodySize', cfg.baseBodySize);
      pushPosError('bandwidthCost', cfg.bandwidthCost);
      break;
    }
    case 'animal': {
      const cfg = asset.config as AnimalConfig;
      pushPosError('moveSpeed', cfg.moveSpeed);
      pushPosError('baseHealthScale', cfg.baseHealthScale);
      pushPosError('baseBodySize', cfg.baseBodySize);
      break;
    }
    case 'item': {
      const cfg = asset.config as ItemConfig;
      pushPosError('mass', cfg.mass);
      pushPosError('stackLimit', cfg.stackLimit);
      break;
    }
  }
}
