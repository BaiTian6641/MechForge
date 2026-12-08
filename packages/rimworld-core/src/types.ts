export type AssetCategory =
  | 'weapon'
  | 'apparel'
  | 'building'
  | 'mechanoid'
  | 'animal'
  | 'item';

export type GraphicClass =
  | 'Graphic_Single'
  | 'Graphic_Multi'
  | 'Graphic_StackCount'
  | 'Graphic_Random'
  | 'Graphic_Linked';

export type ShaderType = 'Cutout' | 'CutoutComplex' | 'Transparent' | 'MetaOverlay';

export type Direction = 'south' | 'east' | 'north' | 'west';

export type BodyType = 'Male' | 'Female' | 'Thin' | 'Hulk' | 'Fat';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type RGBColor = [number, number, number];

export interface DirectionalDrawEntry {
  offset?: Vec3;
  rotationOffset?: number;
}

export interface DrawDataConfig {
  scale?: number;
  layer?: number;
  pivot?: Vec2;
  dataNorth?: DirectionalDrawEntry;
  dataSouth?: DirectionalDrawEntry;
  dataEast?: DirectionalDrawEntry;
  dataWest?: DirectionalDrawEntry;
}

export interface TextureSlotDescriptor {
  id: string;
  label: string;
  group: string;
  required: boolean;
  kind: 'base' | 'mask' | 'icon' | 'turret' | 'projectile';
  direction?: Direction;
  bodyType?: BodyType;
  stageIndex?: number;
  autoMirrorFrom?: string;
  /** Returns path relative to `1.7/Textures/` (with `.png`, forward slashes) */
  relativeOutputPath: string;
  /** Semantic texPath written into XML (without direction suffix or `.png`) */
  xmlTexPath: string;
}

export interface TextureSlotBinding {
  slotId: string;
  sourceSheetId: string;
  sliceId: string;
  /** True when user explicitly overrides or mirrors */
  mirrored?: boolean;
  /** Optional rendered dimensions for validation */
  width?: number;
  height?: number;
}

export interface MeleeToolConfig {
  label: string;
  capacities: string[];
  power: number;
  cooldownTime: number;
}

export interface IngredientCount {
  thingDef: string;
  count: number;
}

export interface WeaponConfig {
  subtype: 'ranged' | 'melee_sharp' | 'melee_blunt';
  parentName: string;
  equippedAngleOffset: number;
  drawSize: number;
  mass: number;
  workToMake: number;
  costList: IngredientCount[];
  costStuffCount?: number;
  stuffCategories: string[];
  weaponTags: string[];
  researchPrerequisite?: string;
  ranged?: {
    range: number;
    warmupTime: number;
    cooldownTime: number;
    burstShotCount: number;
    ticksBetweenBurstShots: number;
    accuracyTouch: number;
    accuracyShort: number;
    accuracyMedium: number;
    accuracyLong: number;
    damageDef: string;
    damageAmount: number;
    armorPenetration: number;
    projectileSpeed: number;
    soundCast: string;
    hasCustomProjectileTexture: boolean;
  };
  meleeTools: MeleeToolConfig[];
}

export interface ApparelConfig {
  subtype: 'clothing' | 'armor' | 'hat' | 'utility';
  parentName: string;
  layers: string[];
  bodyPartGroups: string[];
  enabledBodyTypes: BodyType[];
  useWornGraphicMask: boolean;
  renderUtilityAsPack: boolean;
  mass: number;
  workToMake: number;
  armorSharp: number;
  armorBlunt: number;
  armorHeat: number;
  insulationCold: number;
  insulationHeat: number;
  costStuffCount?: number;
  stuffCategories: string[];
  costList: IngredientCount[];
  tags: string[];
  wornGraphicData?: DrawDataConfig;
  researchPrerequisite?: string;
}

export interface BuildingConfig {
  subtype: 'building' | 'furniture' | 'production' | 'linked' | 'turret';
  parentName: string;
  size: Vec2;
  drawSize: Vec2;
  rotatable: boolean;
  passability: 'Standable' | 'PassThroughOnly' | 'Impassable';
  fillPercent: number;
  altitudeLayer: 'Building' | 'BuildingOnTop' | 'FloorEmplacement' | 'Conduits';
  designationCategory: string;
  maxHitPoints: number;
  workToBuild: number;
  beauty: number;
  flammability: number;
  costList: IngredientCount[];
  costStuffCount?: number;
  stuffCategories: string[];
  powerConsumption?: number;
  linkFlags: string[];
  hasCustomUiIcon: boolean;
  turret?: {
    turretTopDrawSize: number;
    turretTopOffset: Vec2;
    range: number;
    warmupTime: number;
    cooldownTime: number;
    burstShotCount: number;
    damageAmount: number;
    armorPenetration: number;
    projectileSpeed: number;
  };
  researchPrerequisite?: string;
}

export interface MechanoidLifeStage {
  label: string;
  drawSize: number;
  color: RGBColor;
  colorTwo: RGBColor;
}

export interface MechanoidConfig {
  parentName: string;
  kindParentName: string;
  recipeParentName: string;
  bodyDef: string;
  mechWeightClass: 'Light' | 'Medium' | 'Heavy' | 'Ultraheavy';
  moveSpeed: number;
  armorSharp: number;
  armorBlunt: number;
  armorHeat: number;
  baseHealthScale: number;
  baseBodySize: number;
  bandwidthCost: number;
  mechEnergyUsageFactor: number;
  wastepacksPerRecharge: number;
  workSpeedGlobal: number;
  mechFixedSkillLevel: number;
  combatPower: number;
  enabledWorkTypes: string[];
  lifeStages: MechanoidLifeStage[];
  hasTurretOverlay: boolean;
  turretDrawData?: DrawDataConfig;
  turretDefaultWeapon?: string;
  meleeTools: MeleeToolConfig[];
  gestation: {
    enabled: boolean;
    gestator: 'MechGestator' | 'LargeMechGestator';
    gestationCycles: number;
    workAmount: number;
    researchPrerequisite: string;
    ingredients: IngredientCount[];
  };
}

export interface AnimalLifeStage {
  def: 'AnimalBaby' | 'AnimalJuvenile' | 'AnimalAdult';
  minAge: number;
  drawSize: number;
  hasFemaleVariant: boolean;
}

export interface AnimalConfig {
  parentName: string;
  kindParentName: string;
  bodyDef: string;
  moveSpeed: number;
  baseHealthScale: number;
  baseBodySize: number;
  wildness: number;
  lifeExpectancy: number;
  herdAnimal: boolean;
  predator: boolean;
  foodType: string;
  combatPower: number;
  meatLabel: string;
  leatherColor: RGBColor;
  wildBiomes: Array<{ biome: string; commonality: number }>;
  lifeStages: AnimalLifeStage[];
  meleeTools: MeleeToolConfig[];
}

export interface ItemConfig {
  subtype: 'resource_stack' | 'single_item' | 'random_variants';
  parentName: string;
  stackLimit: number;
  mass: number;
  marketValue: number;
  flammability: number;
  deteriorationRate: number;
  thingCategories: string[];
  variantCount: number;
}

export type AssetConfigMap = {
  weapon: WeaponConfig;
  apparel: ApparelConfig;
  building: BuildingConfig;
  mechanoid: MechanoidConfig;
  animal: AnimalConfig;
  item: ItemConfig;
};

export interface ModAsset<C extends AssetCategory = AssetCategory> {
  id: string;
  category: C;
  defName: string;
  label: string;
  description: string;
  graphicClass: GraphicClass;
  shaderType: ShaderType;
  color: RGBColor;
  colorTwo: RGBColor;
  /** Optional override for base texture path prefix inside 1.7/Textures/ */
  texPathOverride?: string;
  slots: Record<string, TextureSlotBinding>;
  config: AssetConfigMap[C];
  /** Optional raw XML override edited by advanced users */
  customXmlOverride?: string;
}

export interface ModMetadata {
  name: string;
  author: string;
  packageId: string;
  modVersion: string;
  description: string;
  /** Optional relative preview key or data URL */
  hasPreviewImage?: boolean;
}

export interface CatalogDefEntry {
  defType: string;
  defName?: string;
  abstractName?: string;
  parentName?: string;
  label?: string;
}

export interface CatalogSnapshot {
  formatVersion: 1;
  name: string;
  sourceModId: string;
  capturedAt: string;
  defs: CatalogDefEntry[];
}

export interface ModProject {
  formatVersion: 2;
  targetRimWorldVersion: '1.7';
  metadata: ModMetadata;
  assets: ModAsset[];
  catalogSnapshots: CatalogSnapshot[];
}

export type FindingLevel = 'error' | 'warning' | 'info';

export interface ValidationFinding {
  code: string;
  level: FindingLevel;
  assetId?: string;
  message: string;
  suggestion?: string;
}

export interface RenderedTextureAsset {
  /** Path relative to `1.7/Textures/` (e.g. `MechForge/Weapons/MF_Rifle/MF_Rifle.png`) */
  relativePath: string;
  /** Raw PNG bytes */
  pngBytes: Uint8Array;
  width: number;
  height: number;
}

export interface ExportManifest {
  targetVersion: '1.7';
  packageId: string;
  modFolderName: string;
  files: string[];
  dependencies: string[];
  findings: ValidationFinding[];
}
