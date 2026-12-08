import type { AssetCategory, BodyType, CatalogSnapshot, RGBColor } from './types.js';

export interface ColorSwatchPreset {
  id: string;
  label: string;
  rgb: RGBColor;
}

export const RIMWORLD_1_7_CONSTANTS = {
  targetVersion: '1.7' as const,
  corePackageId: 'Ludeon.RimWorld',
  biotechPackageId: 'Ludeon.RimWorld.Biotech',
  bodyTypes: ['Male', 'Female', 'Thin', 'Hulk', 'Fat'] as BodyType[],
  directions: ['south', 'east', 'north', 'west'] as const,
  shaderTypes: ['Cutout', 'CutoutComplex', 'Transparent', 'MetaOverlay'] as const,
  graphicClasses: [
    'Graphic_Single',
    'Graphic_Multi',
    'Graphic_StackCount',
    'Graphic_Random',
    'Graphic_Linked',
  ] as const,
  apparelLayers: ['OnSkin', 'Middle', 'Shell', 'Belt', 'Overhead', 'EyeCover'] as const,
  bodyPartGroups: [
    'Torso',
    'Neck',
    'Shoulders',
    'Arms',
    'Hands',
    'Legs',
    'Feet',
    'FullHead',
    'UpperHead',
    'Eyes',
    'Waist',
  ] as const,
  stuffCategories: ['Metallic', 'Woody', 'Stony', 'Fabric', 'Leathery'] as const,
  damageDefs: ['Bullet', 'Cut', 'Stab', 'Blunt', 'Burn', 'Flame', 'EMP', 'Bomb', 'Frostbite'] as const,
  workTypes: [
    { id: 'Firefighter', label: '灭火 Firefighter' },
    { id: 'Doctor', label: '医疗 Doctor' },
    { id: 'Construction', label: '建造 Construction' },
    { id: 'Growing', label: '种植 Growing' },
    { id: 'Mining', label: '采矿 Mining' },
    { id: 'PlantCutting', label: '割除 PlantCutting' },
    { id: 'Smithing', label: '锻造 Smithing' },
    { id: 'Tailoring', label: '裁缝 Tailoring' },
    { id: 'Crafting', label: '制作 Crafting' },
    { id: 'Hauling', label: '搬运 Hauling' },
    { id: 'Cleaning', label: '清洁 Cleaning' },
    { id: 'Research', label: '研究 Research' },
  ] as const,
  designationCategories: [
    'Structure',
    'Production',
    'Furniture',
    'Power',
    'Security',
    'Misc',
    'Floors',
    'Joy',
    'Temperature',
  ] as const,
  mechanoidBodies: [
    'Lancer',
    'Scyther',
    'Pikeman',
    'MechanicalCentipede',
    'MechanicalTermite',
    'Mech_Light',
  ] as const,
  animalBodies: [
    'QuadrupedAnimalWithPaws',
    'QuadrupedAnimalWithHooves',
    'QuadrupedAnimalWithClawsTailAndJowl',
    'Bird',
    'Snake',
    'BeetleLike',
  ] as const,
  biomes: [
    'TemperateForest',
    'BorealForest',
    'TropicalRainforest',
    'AridShrubland',
    'Desert',
    'Tundra',
    'IceSheet',
  ] as const,
  ingredients: [
    'Steel',
    'Plasteel',
    'ComponentIndustrial',
    'ComponentSpacer',
    'WoodLog',
    'Uranium',
    'Gold',
    'Silver',
    'Cloth',
    'DevilstrandCloth',
    'Synthread',
    'Hyperweave',
    'SubcoreBasic',
    'SubcoreRegular',
    'SubcoreHigh',
  ] as const,
  researchProjects: [
    '',
    'Smithing',
    'Machining',
    'Gunsmithing',
    'BlowbackOperation',
    'GasOperation',
    'PrecisionRifling',
    'ChargedShot',
    'FlakArmor',
    'ReconArmor',
    'PoweredArmor',
    'GunTurrets',
    'HeavyTurrets',
    'BasicMechtech',
    'StandardMechtech',
    'HighMechtech',
    'UltraMechtech',
  ] as const,
  thingCategories: [
    'ResourcesRaw',
    'Manufactured',
    'ItemsMisc',
    'Textiles',
    'Medicine',
  ] as const,
};

export const MATERIAL_SWATCH_PRESETS: ColorSwatchPreset[] = [
  { id: 'white', label: '原色 / 白色', rgb: [255, 255, 255] },
  { id: 'steel', label: '钢铁 Steel', rgb: [131, 134, 137] },
  { id: 'plasteel', label: '玻璃钢 Plasteel', rgb: [160, 178, 181] },
  { id: 'uranium', label: '铀 Uranium', rgb: [100, 102, 100] },
  { id: 'gold', label: '黄金 Gold', rgb: [226, 195, 92] },
  { id: 'olive', label: '军绿涂装 Olive', rgb: [98, 118, 92] },
  { id: 'devilstrand', label: '恶魔布 Devilstrand', rgb: [180, 60, 60] },
  { id: 'synthread', label: '合成纤维 Synthread', rgb: [115, 166, 178] },
  { id: 'hyperweave', label: '超织物 Hyperweave', rgb: [52, 114, 168] },
  { id: 'charcoal', label: '碳黑装甲 Charcoal', rgb: [54, 60, 66] },
];

export const CATEGORY_LABELS: Record<AssetCategory, { zh: string; en: string; folder: string; summary: string }> = {
  weapon: {
    zh: '武器',
    en: 'Weapon',
    folder: 'Weapons',
    summary: '远程枪械（含弹丸）与近战锐器/钝器',
  },
  apparel: {
    zh: '服装与装备',
    en: 'Apparel',
    folder: 'Apparel',
    summary: '衣物、护甲、头饰与背包，支持 5 体型穿着贴图',
  },
  building: {
    zh: '建筑与炮塔',
    en: 'Building',
    folder: 'Buildings',
    summary: '建筑、家具、工作台、连体墙与防御炮塔',
  },
  mechanoid: {
    zh: '机械体',
    en: 'Mechanoid',
    folder: 'Mechanoids',
    summary: '基于原版 Biotech（零 DMS2 依赖），含多阶段与孕育配方',
  },
  animal: {
    zh: '动物',
    en: 'Animal',
    folder: 'Animals',
    summary: '原版生物，支持幼年/亚成年/成年与雌雄变体',
  },
  item: {
    zh: '物品与素材',
    en: 'Item',
    folder: 'Items',
    summary: '堆叠资源、单图杂物与随机变体物品',
  },
};

export interface MergedCatalogIndex {
  defNamesByType: Record<string, Set<string>>;
  abstractNamesByType: Record<string, Set<string>>;
  loadedMods: string[];
}

/**
 * Merges built-in RimWorld 1.7 Vanilla Core/Biotech definitions with optional
 * user-imported CatalogSnapshots (e.g., exported from a RimWorld 1.7 install).
 */
export function buildCatalogIndex(snapshots: CatalogSnapshot[] = []): MergedCatalogIndex {
  const defNamesByType: Record<string, Set<string>> = {
    BodyDef: new Set([...RIMWORLD_1_7_CONSTANTS.mechanoidBodies, ...RIMWORLD_1_7_CONSTANTS.animalBodies, 'Human']),
    WorkTypeDef: new Set(RIMWORLD_1_7_CONSTANTS.workTypes.map((w) => w.id)),
    ShaderTypeDef: new Set(RIMWORLD_1_7_CONSTANTS.shaderTypes),
    DamageDef: new Set(RIMWORLD_1_7_CONSTANTS.damageDefs),
    StuffCategoryDef: new Set(RIMWORLD_1_7_CONSTANTS.stuffCategories),
    ApparelLayerDef: new Set(RIMWORLD_1_7_CONSTANTS.apparelLayers),
    BodyPartGroupDef: new Set(RIMWORLD_1_7_CONSTANTS.bodyPartGroups),
    DesignationCategoryDef: new Set(RIMWORLD_1_7_CONSTANTS.designationCategories),
    BiomeDef: new Set(RIMWORLD_1_7_CONSTANTS.biomes),
    ResearchProjectDef: new Set(RIMWORLD_1_7_CONSTANTS.researchProjects.filter(Boolean)),
    ThingDef: new Set([
      ...RIMWORLD_1_7_CONSTANTS.ingredients,
      'MechGestator',
      'LargeMechGestator',
      'TableMachining',
      'ElectricTailoringBench',
      'HandTailoringBench',
      'ElectricSmithy',
      'FueledSmithy',
      'FabricationBench',
    ]),
    LifeStageDef: new Set(['MechanoidFullyFormed', 'AnimalBaby', 'AnimalJuvenile', 'AnimalAdult']),
  };

  const abstractNamesByType: Record<string, Set<string>> = {
    ThingDef: new Set([
      'BaseHumanMakeableGun',
      'BaseMeleeWeapon_Sharp_Quality',
      'BaseMeleeWeapon_Blunt_Quality',
      'BaseBullet',
      'BaseWeaponTurret',
      'ApparelMakeableBase',
      'ArmorMachineableBase',
      'HatMakeableBase',
      'ApparelNoQualityBase',
      'BuildingBase',
      'FurnitureBase',
      'BenchBase',
      'BaseMechanoid',
      'LightMechanoid',
      'BaseMechanoidWalker',
      'AnimalThingBase',
      'ResourceBase',
    ]),
    PawnKindDef: new Set(['BaseMechanoidKind', 'AnimalKindBase']),
    RecipeDef: new Set(['BaseMechanoidRecipe']),
  };

  const loadedMods = [RIMWORLD_1_7_CONSTANTS.corePackageId, RIMWORLD_1_7_CONSTANTS.biotechPackageId];

  for (const snap of snapshots) {
    if (!loadedMods.includes(snap.sourceModId)) {
      loadedMods.push(snap.sourceModId);
    }
    for (const def of snap.defs) {
      if (def.defName) {
        if (!defNamesByType[def.defType]) defNamesByType[def.defType] = new Set();
        defNamesByType[def.defType]!.add(def.defName);
      }
      if (def.abstractName) {
        if (!abstractNamesByType[def.defType]) abstractNamesByType[def.defType] = new Set();
        abstractNamesByType[def.defType]!.add(def.abstractName);
      }
    }
  }

  return { defNamesByType, abstractNamesByType, loadedMods };
}
