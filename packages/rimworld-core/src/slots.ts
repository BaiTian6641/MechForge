import { CATEGORY_LABELS } from './catalog.js';
import type {
  AnimalConfig,
  ApparelConfig,
  BuildingConfig,
  Direction,
  ItemConfig,
  MechanoidConfig,
  ModAsset,
  TextureSlotDescriptor,
  WeaponConfig,
} from './types.js';

const DIR_LABELS: Record<Direction, string> = {
  south: '南向 South',
  east: '东向 East',
  north: '北向 North',
  west: '西向 West',
};

export function sanitizePathSegment(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_]/g, '_') || 'Asset';
}

export function getBaseTexPath(asset: ModAsset, modPrefix = 'MechForge'): string {
  if (asset.texPathOverride && asset.texPathOverride.trim().length > 0) {
    return asset.texPathOverride.trim().replace(/^\/+|\/+$/g, '');
  }
  const folder = CATEGORY_LABELS[asset.category].folder;
  const safeId = sanitizePathSegment(asset.defName || asset.id);
  return `${sanitizePathSegment(modPrefix)}/${folder}/${safeId}/${safeId}`;
}

function addDirectionalSlots(
  slots: TextureSlotDescriptor[],
  opts: {
    idPrefix: string;
    group: string;
    xmlTexPath: string;
    includeMask: boolean;
    requiredBase?: boolean;
    bodyType?: TextureSlotDescriptor['bodyType'];
    stageIndex?: number;
  },
): void {
  const dirs: Direction[] = ['south', 'east', 'north', 'west'];
  const reqBase = opts.requiredBase ?? true;

  for (const dir of dirs) {
    const isWest = dir === 'west';
    slots.push({
      id: `${opts.idPrefix}.${dir}`,
      label: `${DIR_LABELS[dir]}${isWest ? '（可镜像东向）' : ''}`,
      group: opts.group,
      required: reqBase && !isWest,
      kind: 'base',
      direction: dir,
      bodyType: opts.bodyType,
      stageIndex: opts.stageIndex,
      autoMirrorFrom: isWest ? `${opts.idPrefix}.east` : undefined,
      xmlTexPath: opts.xmlTexPath,
      relativeOutputPath: `${opts.xmlTexPath}_${dir}.png`,
    });
  }

  if (opts.includeMask) {
    for (const dir of dirs) {
      const isWest = dir === 'west';
      slots.push({
        id: `${opts.idPrefix}.${dir}_m`,
        label: `${DIR_LABELS[dir]} 遮罩 (_${dir}m)`,
        group: `${opts.group} · Mask 遮罩`,
        required: !isWest,
        kind: 'mask',
        direction: dir,
        bodyType: opts.bodyType,
        stageIndex: opts.stageIndex,
        autoMirrorFrom: isWest ? `${opts.idPrefix}.east_m` : undefined,
        xmlTexPath: opts.xmlTexPath,
        // RimWorld CutoutComplex multi-direction mask suffix is `_southm.png`, NOT `_south_m.png`
        relativeOutputPath: `${opts.xmlTexPath}_${dir}m.png`,
      });
    }
  }
}

/**
 * Generates the exact deterministic texture slot matrix for any RimWorld 1.7 asset.
 */
export function getTextureSlots(asset: ModAsset, modPrefix = 'MechForge'): TextureSlotDescriptor[] {
  const baseTex = getBaseTexPath(asset, modPrefix);
  const useMask = asset.shaderType === 'CutoutComplex';
  const slots: TextureSlotDescriptor[] = [];

  switch (asset.category) {
    case 'weapon': {
      const cfg = asset.config as WeaponConfig;
      slots.push({
        id: 'weapon.main',
        label: '武器主贴图 (Graphic_Single)',
        group: '武器外观',
        required: true,
        kind: 'base',
        xmlTexPath: baseTex,
        relativeOutputPath: `${baseTex}.png`,
      });
      if (useMask) {
        slots.push({
          id: 'weapon.mask',
          label: '武器染色遮罩 (_m)',
          group: '武器外观 · Mask 遮罩',
          required: true,
          kind: 'mask',
          xmlTexPath: baseTex,
          relativeOutputPath: `${baseTex}_m.png`,
        });
      }
      if (cfg.subtype === 'ranged' && cfg.ranged?.hasCustomProjectileTexture) {
        const projPath = `${baseTex}_Projectile`;
        slots.push({
          id: 'weapon.projectile',
          label: '自定义弹丸贴图',
          group: '弹丸外观',
          required: true,
          kind: 'projectile',
          xmlTexPath: projPath,
          relativeOutputPath: `${projPath}.png`,
        });
      }
      break;
    }

    case 'apparel': {
      const cfg = asset.config as ApparelConfig;
      slots.push({
        id: 'apparel.ground',
        label: '地面/物品栏图标 (Graphic_Single)',
        group: '地面与图标',
        required: true,
        kind: 'base',
        xmlTexPath: baseTex,
        relativeOutputPath: `${baseTex}.png`,
      });
      if (useMask) {
        slots.push({
          id: 'apparel.ground_m',
          label: '地面图标遮罩 (_m)',
          group: '地面与图标 · Mask 遮罩',
          required: true,
          kind: 'mask',
          xmlTexPath: baseTex,
          relativeOutputPath: `${baseTex}_m.png`,
        });
      }

      const wornBase = `${baseTex}_Worn`;
      const wornMask = cfg.useWornGraphicMask;

      if (cfg.subtype === 'hat' || cfg.subtype === 'utility') {
        addDirectionalSlots(slots, {
          idPrefix: 'worn.shared',
          group: cfg.subtype === 'hat' ? '头部穿着贴图' : '背饰/装备穿着贴图',
          xmlTexPath: wornBase,
          includeMask: wornMask,
        });
      } else {
        const bodyTypes = cfg.enabledBodyTypes.length > 0 ? cfg.enabledBodyTypes : (['Male'] as const);
        for (const bt of bodyTypes) {
          addDirectionalSlots(slots, {
            idPrefix: `worn.${bt}`,
            group: `穿着贴图 · 体型 ${bt}`,
            xmlTexPath: `${wornBase}_${bt}`,
            includeMask: wornMask,
            bodyType: bt,
          });
        }
      }
      break;
    }

    case 'building': {
      const cfg = asset.config as BuildingConfig;
      if (asset.graphicClass === 'Graphic_Multi' && cfg.rotatable) {
        addDirectionalSlots(slots, {
          idPrefix: 'building.base',
          group: '建筑四向主体',
          xmlTexPath: baseTex,
          includeMask: useMask,
        });
      } else {
        const singleLabel =
          asset.graphicClass === 'Graphic_Linked'
            ? '连体墙 4×4 邻接图集 (Graphic_Linked)'
            : '建筑主体单图 (Graphic_Single)';
        slots.push({
          id: 'building.main',
          label: singleLabel,
          group: '建筑主体',
          required: true,
          kind: 'base',
          xmlTexPath: baseTex,
          relativeOutputPath: `${baseTex}.png`,
        });
        if (useMask) {
          slots.push({
            id: 'building.mask',
            label: '建筑染色遮罩 (_m)',
            group: '建筑主体 · Mask 遮罩',
            required: true,
            kind: 'mask',
            xmlTexPath: baseTex,
            relativeOutputPath: `${baseTex}_m.png`,
          });
        }
      }

      if (cfg.subtype === 'turret') {
        const topPath = `${baseTex}_TurretTop`;
        slots.push({
          id: 'building.turretTop',
          label: '炮塔旋转炮管层 (Turret Top)',
          group: '炮塔顶层',
          required: true,
          kind: 'turret',
          xmlTexPath: topPath,
          relativeOutputPath: `${topPath}.png`,
        });
      }

      if (cfg.hasCustomUiIcon) {
        const iconPath = `${baseTex}_MenuIcon`;
        slots.push({
          id: 'building.uiIcon',
          label: '建造菜单独立图标 (uiIconPath)',
          group: '菜单图标',
          required: false,
          kind: 'icon',
          xmlTexPath: iconPath,
          relativeOutputPath: `${iconPath}.png`,
        });
      }
      break;
    }

    case 'mechanoid': {
      const cfg = asset.config as MechanoidConfig;
      const stages = cfg.lifeStages.length > 0 ? cfg.lifeStages : [{ label: '标准阶段', drawSize: 1.5, color: asset.color, colorTwo: asset.colorTwo }];
      stages.forEach((stage, index) => {
        const stageTex = stages.length === 1 ? baseTex : `${baseTex}_Stage${index}`;
        addDirectionalSlots(slots, {
          idPrefix: `mech.stage${index}`,
          group: `阶段 ${index + 1} · ${stage.label}`,
          xmlTexPath: stageTex,
          includeMask: useMask,
          stageIndex: index,
        });
      });

      if (cfg.hasTurretOverlay) {
        const turretTex = `${baseTex}_Turret`;
        slots.push({
          id: 'mech.turretOverlay',
          label: '机械体炮塔/武装挂件预览层',
          group: '附加挂件层',
          required: false,
          kind: 'turret',
          xmlTexPath: turretTex,
          relativeOutputPath: `${turretTex}.png`,
        });
      }
      break;
    }

    case 'animal': {
      const cfg = asset.config as AnimalConfig;
      cfg.lifeStages.forEach((stage, index) => {
        const stageTex = `${baseTex}_${stage.def}`;
        addDirectionalSlots(slots, {
          idPrefix: `animal.stage${index}`,
          group: `阶段 ${index + 1} · ${stage.def}`,
          xmlTexPath: stageTex,
          includeMask: useMask,
          stageIndex: index,
        });
        if (stage.hasFemaleVariant) {
          addDirectionalSlots(slots, {
            idPrefix: `animal.stage${index}.female`,
            group: `阶段 ${index + 1} · ${stage.def} (雌性变体)`,
            xmlTexPath: `${stageTex}_Female`,
            includeMask: useMask,
            requiredBase: false,
            stageIndex: index,
          });
        }
      });
      break;
    }

    case 'item': {
      const cfg = asset.config as ItemConfig;
      if (cfg.subtype === 'resource_stack') {
        const stackFolder = `${baseTex}_Stack`;
        const suffixes = ['a', 'b', 'c'] as const;
        const labels = ['低堆叠 (_a)', '中堆叠 (_b)', '满堆叠 (_c)'];
        suffixes.forEach((s, i) => {
          slots.push({
            id: `item.stack_${s}`,
            label: labels[i]!,
            group: '堆叠贴图组 (Graphic_StackCount)',
            required: true,
            kind: 'base',
            xmlTexPath: stackFolder,
            relativeOutputPath: `${stackFolder}/${sanitizePathSegment(asset.defName)}_${s}.png`,
          });
          if (useMask) {
            slots.push({
              id: `item.stack_${s}_m`,
              label: `${labels[i]} 遮罩`,
              group: '堆叠贴图组 · Mask 遮罩',
              required: true,
              kind: 'mask',
              xmlTexPath: stackFolder,
              relativeOutputPath: `${stackFolder}/${sanitizePathSegment(asset.defName)}_${s}_m.png`,
            });
          }
        });
      } else if (cfg.subtype === 'random_variants') {
        const randFolder = `${baseTex}_Variants`;
        const count = Math.max(1, Math.min(8, cfg.variantCount || 3));
        for (let i = 1; i <= count; i++) {
          slots.push({
            id: `item.variant_${i}`,
            label: `随机变体 #${i}`,
            group: '随机变体组 (Graphic_Random)',
            required: i === 1,
            kind: 'base',
            xmlTexPath: randFolder,
            relativeOutputPath: `${randFolder}/${sanitizePathSegment(asset.defName)}_v${i}.png`,
          });
        }
      } else {
        slots.push({
          id: 'item.main',
          label: '物品贴图 (Graphic_Single)',
          group: '物品外观',
          required: true,
          kind: 'base',
          xmlTexPath: baseTex,
          relativeOutputPath: `${baseTex}.png`,
        });
        if (useMask) {
          slots.push({
            id: 'item.mask',
            label: '物品染色遮罩 (_m)',
            group: '物品外观 · Mask 遮罩',
            required: true,
            kind: 'mask',
            xmlTexPath: baseTex,
            relativeOutputPath: `${baseTex}_m.png`,
          });
        }
      }
      break;
    }
  }

  return slots;
}
