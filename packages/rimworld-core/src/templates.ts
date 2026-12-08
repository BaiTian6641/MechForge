import type {
  AnimalConfig,
  ApparelConfig,
  AssetCategory,
  BuildingConfig,
  ItemConfig,
  MechanoidConfig,
  ModAsset,
  ModProject,
  WeaponConfig,
} from './types.js';

let counter = 0;

function makeId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter}`;
}

export function createDefaultAsset<C extends AssetCategory>(
  category: C,
  defName?: string,
  label?: string,
): ModAsset<C> {
  return createDefaultAssetInternal(category, defName, label) as ModAsset<C>;
}

function createDefaultAssetInternal(
  category: AssetCategory,
  defName?: string,
  label?: string,
): ModAsset {
  switch (category) {
    case 'weapon': {
      const config: WeaponConfig = {
        subtype: 'ranged',
        parentName: 'BaseHumanMakeableGun',
        equippedAngleOffset: 0,
        drawSize: 1.0,
        mass: 3.4,
        workToMake: 18000,
        costList: [
          { thingDef: 'Steel', count: 55 },
          { thingDef: 'ComponentIndustrial', count: 5 },
        ],
        stuffCategories: [],
        weaponTags: ['IndustrialGunAdvanced'],
        researchPrerequisite: 'PrecisionRifling',
        ranged: {
          range: 30.9,
          warmupTime: 1.4,
          cooldownTime: 1.7,
          burstShotCount: 3,
          ticksBetweenBurstShots: 9,
          accuracyTouch: 0.62,
          accuracyShort: 0.72,
          accuracyMedium: 0.66,
          accuracyLong: 0.56,
          damageDef: 'Bullet',
          damageAmount: 13,
          armorPenetration: 0.2,
          projectileSpeed: 72,
          soundCast: 'Shot_AssaultRifle',
          hasCustomProjectileTexture: false,
        },
        meleeTools: [
          { label: 'stock', capacities: ['Blunt'], power: 9, cooldownTime: 2.0 },
          { label: 'barrel', capacities: ['Blunt', 'Poke'], power: 9, cooldownTime: 2.0 },
        ],
      };
      return {
        id: makeId('wpn'),
        category: 'weapon',
        defName: defName ?? 'MF_PulseCarbine',
        label: label ?? '脉冲卡宾枪',
        description: '一款模块化的工业级突击卡宾枪，使用 MechForge 制作。',
        graphicClass: 'Graphic_Single',
        shaderType: 'CutoutComplex',
        color: [160, 178, 181],
        colorTwo: [226, 195, 92],
        slots: {},
        config,
      };
    }

    case 'apparel': {
      const config: ApparelConfig = {
        subtype: 'armor',
        parentName: 'ArmorMachineableBase',
        layers: ['Middle', 'Shell'],
        bodyPartGroups: ['Torso', 'Neck', 'Shoulders', 'Arms'],
        enabledBodyTypes: ['Male', 'Female', 'Thin', 'Hulk', 'Fat'],
        useWornGraphicMask: true,
        renderUtilityAsPack: false,
        mass: 6.5,
        workToMake: 24000,
        armorSharp: 0.72,
        armorBlunt: 0.34,
        armorHeat: 0.28,
        insulationCold: 14,
        insulationHeat: 8,
        costStuffCount: 50,
        stuffCategories: ['Metallic'],
        costList: [{ thingDef: 'ComponentIndustrial', count: 3 }],
        tags: ['IndustrialMilitaryAdvanced'],
        wornGraphicData: {
          scale: 1,
          dataNorth: { offset: [0, 0, 0] },
          dataSouth: { offset: [0, 0, 0] },
          dataEast: { offset: [0, 0, 0] },
          dataWest: { offset: [0, 0, 0] },
        },
        researchPrerequisite: 'FlakArmor',
      };
      return {
        id: makeId('app'),
        category: 'apparel',
        defName: defName ?? 'MF_TacticalRig',
        label: label ?? '战术复合胸甲',
        description: '覆盖躯干与肩部的模块化战术护甲，支持主副色遮罩染色。',
        graphicClass: 'Graphic_Single',
        shaderType: 'CutoutComplex',
        color: [98, 118, 92],
        colorTwo: [200, 170, 90],
        slots: {},
        config,
      };
    }

    case 'building': {
      const config: BuildingConfig = {
        subtype: 'turret',
        parentName: 'BuildingBase',
        size: [1, 1],
        drawSize: [1.2, 1.2],
        rotatable: false,
        passability: 'PassThroughOnly',
        fillPercent: 0.55,
        altitudeLayer: 'Building',
        designationCategory: 'Security',
        maxHitPoints: 160,
        workToBuild: 2400,
        beauty: -8,
        flammability: 0.2,
        costList: [
          { thingDef: 'Steel', count: 110 },
          { thingDef: 'ComponentIndustrial', count: 4 },
        ],
        stuffCategories: [],
        powerConsumption: 120,
        linkFlags: [],
        hasCustomUiIcon: false,
        turret: {
          turretTopDrawSize: 1.5,
          turretTopOffset: [0, 0.08],
          range: 28.9,
          warmupTime: 0.5,
          cooldownTime: 3.8,
          burstShotCount: 3,
          damageAmount: 14,
          armorPenetration: 0.22,
          projectileSpeed: 74,
        },
        researchPrerequisite: 'GunTurrets',
      };
      return {
        id: makeId('bld'),
        category: 'building',
        defName: defName ?? 'MF_AutoTurret',
        label: label ?? '哨兵自动机枪塔',
        description: '紧凑型自动防御机枪塔，支持底座与旋转炮管分离贴图。',
        graphicClass: 'Graphic_Single',
        shaderType: 'CutoutComplex',
        color: [131, 134, 137],
        colorTwo: [180, 60, 60],
        slots: {},
        config,
      };
    }

    case 'mechanoid': {
      const config: MechanoidConfig = {
        parentName: 'BaseMechanoid',
        kindParentName: 'BaseMechanoidKind',
        recipeParentName: 'BaseMechanoidRecipe',
        bodyDef: 'Lancer',
        mechWeightClass: 'Light',
        moveSpeed: 4.8,
        armorSharp: 0.42,
        armorBlunt: 0.24,
        armorHeat: 0.3,
        baseHealthScale: 0.9,
        baseBodySize: 0.9,
        bandwidthCost: 1,
        mechEnergyUsageFactor: 0.75,
        wastepacksPerRecharge: 2,
        workSpeedGlobal: 0.85,
        mechFixedSkillLevel: 10,
        combatPower: 95,
        enabledWorkTypes: ['Hauling', 'Cleaning'],
        lifeStages: [
          {
            label: '标准服役形态',
            drawSize: 1.45,
            color: [115, 166, 178],
            colorTwo: [226, 195, 92],
          },
        ],
        hasTurretOverlay: true,
        turretDrawData: {
          pivot: [0.5, 0.5],
          dataSouth: { offset: [0, 0, 0.05] },
          dataEast: { offset: [0.12, 0, 0.12] },
          dataNorth: { offset: [0, 0, 0.18] },
          dataWest: { offset: [-0.12, 0, 0.12] },
        },
        meleeTools: [
          { label: 'chassis ram', capacities: ['Blunt'], power: 8, cooldownTime: 2.2 },
        ],
        gestation: {
          enabled: true,
          gestator: 'MechGestator',
          gestationCycles: 2,
          workAmount: 1800,
          researchPrerequisite: 'BasicMechtech',
          ingredients: [
            { thingDef: 'Steel', count: 80 },
            { thingDef: 'ComponentIndustrial', count: 4 },
            { thingDef: 'SubcoreBasic', count: 1 },
          ],
        },
      };
      return {
        id: makeId('mch'),
        category: 'mechanoid',
        defName: defName ?? 'MF_ScoutDrone',
        label: label ?? '侦察型工蜂机械体',
        description: '基于原版 Biotech 框架构建的轻型多功能侦察机械体（无需 DMS2 前置）。',
        graphicClass: 'Graphic_Multi',
        shaderType: 'CutoutComplex',
        color: [115, 166, 178],
        colorTwo: [226, 195, 92],
        slots: {},
        config,
      };
    }

    case 'animal': {
      const config: AnimalConfig = {
        parentName: 'AnimalThingBase',
        kindParentName: 'AnimalKindBase',
        bodyDef: 'QuadrupedAnimalWithPaws',
        moveSpeed: 5.2,
        baseHealthScale: 1.1,
        baseBodySize: 1.0,
        wildness: 0.55,
        lifeExpectancy: 14,
        herdAnimal: true,
        predator: false,
        foodType: 'VegetarianRoughAnimal',
        combatPower: 70,
        meatLabel: '兽肉',
        leatherColor: [148, 122, 96],
        wildBiomes: [
          { biome: 'TemperateForest', commonality: 0.6 },
          { biome: 'BorealForest', commonality: 0.4 },
        ],
        lifeStages: [
          { def: 'AnimalBaby', minAge: 0, drawSize: 0.9, hasFemaleVariant: false },
          { def: 'AnimalJuvenile', minAge: 0.25, drawSize: 1.25, hasFemaleVariant: false },
          { def: 'AnimalAdult', minAge: 0.8, drawSize: 1.65, hasFemaleVariant: false },
        ],
        meleeTools: [
          { label: 'left claw', capacities: ['Scratch'], power: 8, cooldownTime: 1.8 },
          { label: 'teeth', capacities: ['Bite'], power: 10, cooldownTime: 2.0 },
        ],
      };
      return {
        id: makeId('anm'),
        category: 'animal',
        defName: defName ?? 'MF_FrostLynx',
        label: label ?? '霜原猞猁',
        description: '栖息于温带与寒带针叶林的敏捷生物，支持多生命阶段贴图。',
        graphicClass: 'Graphic_Multi',
        shaderType: 'Cutout',
        color: [255, 255, 255],
        colorTwo: [255, 255, 255],
        slots: {},
        config,
      };
    }

    case 'item': {
      const config: ItemConfig = {
        subtype: 'resource_stack',
        parentName: 'ResourceBase',
        stackLimit: 75,
        mass: 0.45,
        marketValue: 18,
        flammability: 0.2,
        deteriorationRate: 0.5,
        thingCategories: ['Manufactured'],
        variantCount: 3,
      };
      return {
        id: makeId('itm'),
        category: 'item',
        defName: defName ?? 'MF_AlloyIngot',
        label: label ?? '复合钛合金锭',
        description: '高强度工业合金材料，支持按堆叠数量自动切换三档外观。',
        graphicClass: 'Graphic_StackCount',
        shaderType: 'Cutout',
        color: [255, 255, 255],
        colorTwo: [255, 255, 255],
        slots: {},
        config,
      };
    }
  }
}

export function createDefaultProject(): ModProject {
  return {
    formatVersion: 2,
    targetRimWorldVersion: '1.7',
    metadata: {
      name: 'MechForge Custom Mod',
      author: 'MechForge Creator',
      packageId: 'local.mechforge.studio',
      modVersion: '1.0.0',
      description: 'Created with MechForge v2.0 — RimWorld 1.7 Universal Art-to-Mod Studio.',
      hasPreviewImage: false,
    },
    assets: [
      createDefaultAsset('mechanoid'),
      createDefaultAsset('weapon'),
    ],
    catalogSnapshots: [],
  };
}
