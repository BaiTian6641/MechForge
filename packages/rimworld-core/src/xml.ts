import { RIMWORLD_1_7_CONSTANTS } from './catalog.js';
import { getBaseTexPath, getTextureSlots } from './slots.js';
import type {
  AnimalConfig,
  ApparelConfig,
  BuildingConfig,
  DrawDataConfig,
  ItemConfig,
  MechanoidConfig,
  ModAsset,
  ModProject,
  RGBColor,
  Vec2,
  Vec3,
  WeaponConfig,
} from './types.js';

export interface XmlNode {
  tag: string;
  attrs?: Record<string, string>;
  text?: string;
  children?: XmlNode[];
  comment?: string;
}

export function el(
  tag: string,
  content?: string | number | boolean | XmlNode[] | null,
  attrs?: Record<string, string>,
): XmlNode {
  if (Array.isArray(content)) {
    return { tag, attrs, children: content };
  }
  if (content === undefined || content === null) {
    return { tag, attrs };
  }
  return { tag, attrs, text: String(content) };
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlAttr(value: string): string {
  return escapeXmlText(value)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatRgb(rgb: RGBColor): string {
  return `(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}

export function formatVec2(v: Vec2): string {
  return `(${v[0]}, ${v[1]})`;
}

export function formatVec3(v: Vec3): string {
  return `(${v[0]}, ${v[1]}, ${v[2]})`;
}

function isWhite(rgb: RGBColor): boolean {
  return rgb[0] === 255 && rgb[1] === 255 && rgb[2] === 255;
}

function renderNode(node: XmlNode, indent: number): string {
  const pad = '  '.repeat(indent);
  const attrStr = node.attrs
    ? Object.entries(node.attrs)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => ` ${k}="${escapeXmlAttr(v)}"`)
        .join('')
    : '';

  if (node.children && node.children.length > 0) {
    const inner = node.children.map((c) => renderNode(c, indent + 1)).join('\n');
    return `${pad}<${node.tag}${attrStr}>\n${inner}\n${pad}</${node.tag}>`;
  }
  if (node.text !== undefined) {
    return `${pad}<${node.tag}${attrStr}>${escapeXmlText(node.text)}</${node.tag}>`;
  }
  return `${pad}<${node.tag}${attrStr} />`;
}

export function serializeXmlDocument(root: XmlNode): string {
  return `<?xml version="1.0" encoding="utf-8"?>\n${renderNode(root, 0)}\n`;
}

function buildDrawDataNode(tag: string, drawData?: DrawDataConfig): XmlNode | null {
  if (!drawData) return null;
  const children: XmlNode[] = [];
  if (drawData.scale !== undefined && drawData.scale !== 1) {
    children.push(el('scale', drawData.scale));
  }
  if (drawData.layer !== undefined || drawData.pivot !== undefined) {
    const defChildren: XmlNode[] = [];
    if (drawData.layer !== undefined) defChildren.push(el('layer', drawData.layer));
    if (drawData.pivot !== undefined) defChildren.push(el('pivot', formatVec2(drawData.pivot)));
    children.push(el('defaultData', defChildren));
  }

  const dirs: Array<['dataNorth' | 'dataSouth' | 'dataEast' | 'dataWest', DrawDataConfig['dataNorth']]> = [
    ['dataNorth', drawData.dataNorth],
    ['dataSouth', drawData.dataSouth],
    ['dataEast', drawData.dataEast],
    ['dataWest', drawData.dataWest],
  ];
  for (const [dirTag, entry] of dirs) {
    if (!entry) continue;
    const dc: XmlNode[] = [];
    if (entry.offset) dc.push(el('offset', formatVec3(entry.offset)));
    if (entry.rotationOffset !== undefined) dc.push(el('rotationOffset', entry.rotationOffset));
    if (dc.length > 0) children.push(el(dirTag, dc));
  }

  return children.length > 0 ? el(tag, children) : null;
}

export function computeModDependencies(project: ModProject): Array<{ packageId: string; displayName: string }> {
  const deps: Array<{ packageId: string; displayName: string }> = [];
  const hasMechanoid = project.assets.some((a) => a.category === 'mechanoid');
  if (hasMechanoid) {
    deps.push({
      packageId: RIMWORLD_1_7_CONSTANTS.biotechPackageId,
      displayName: 'Biotech',
    });
  }
  return deps;
}

export function generateAboutXml(project: ModProject): string {
  const { metadata } = project;
  const deps = computeModDependencies(project);
  const loadAfter = [RIMWORLD_1_7_CONSTANTS.corePackageId, ...deps.map((d) => d.packageId)];

  const children: XmlNode[] = [
    el('name', metadata.name),
    el('author', metadata.author),
    el('packageId', metadata.packageId),
    el('modVersion', metadata.modVersion || '1.0.0'),
    el('supportedVersions', [el('li', RIMWORLD_1_7_CONSTANTS.targetVersion)]),
    el('description', metadata.description),
  ];

  if (deps.length > 0) {
    children.push(
      el(
        'modDependencies',
        deps.map((d) => el('li', [el('packageId', d.packageId), el('displayName', d.displayName)])),
      ),
    );
  }

  children.push(
    el(
      'loadAfter',
      loadAfter.map((id) => el('li', id)),
    ),
  );

  return serializeXmlDocument(el('ModMetaData', children));
}

export function generateLoadFoldersXml(): string {
  return serializeXmlDocument(
    el('loadFolders', [el('v1.7', [el('li', '/'), el('li', '1.7')])]),
  );
}

function getModPrefix(project: ModProject): string {
  const parts = project.metadata.packageId.split('.');
  return parts[parts.length - 1] || 'MechForge';
}

function buildWeaponDefs(asset: ModAsset<'weapon'>, modPrefix: string): XmlNode[] {
  const cfg = asset.config as WeaponConfig;
  const baseTex = getBaseTexPath(asset, modPrefix);
  const defs: XmlNode[] = [];

  const graphicChildren: XmlNode[] = [
    el('texPath', baseTex),
    el('graphicClass', 'Graphic_Single'),
  ];
  if (asset.shaderType !== 'Cutout') graphicChildren.push(el('shaderType', asset.shaderType));
  if (cfg.drawSize !== 1) graphicChildren.push(el('drawSize', cfg.drawSize));
  if (!isWhite(asset.color) || asset.shaderType === 'CutoutComplex') {
    graphicChildren.push(el('color', formatRgb(asset.color)));
  }
  if (asset.shaderType === 'CutoutComplex' && !isWhite(asset.colorTwo)) {
    graphicChildren.push(el('colorTwo', formatRgb(asset.colorTwo)));
  }

  const statBases: XmlNode[] = [
    el('WorkToMake', cfg.workToMake),
    el('Mass', cfg.mass),
  ];
  if (cfg.subtype === 'ranged' && cfg.ranged) {
    statBases.push(
      el('AccuracyTouch', cfg.ranged.accuracyTouch),
      el('AccuracyShort', cfg.ranged.accuracyShort),
      el('AccuracyMedium', cfg.ranged.accuracyMedium),
      el('AccuracyLong', cfg.ranged.accuracyLong),
      el('RangedWeapon_Cooldown', cfg.ranged.cooldownTime),
    );
  }

  const thingChildren: XmlNode[] = [
    el('defName', asset.defName),
    el('label', asset.label),
    el('description', asset.description),
    el('graphicData', graphicChildren),
    ...(cfg.subtype === 'ranged' ? [el('soundInteract', 'Interact_Rifle')] : []),
    el('statBases', statBases),
  ];

  // RimWorld: equippedAngleOffset is a direct child of ThingDef
  if (cfg.equippedAngleOffset !== 0) {
    thingChildren.push(el('equippedAngleOffset', cfg.equippedAngleOffset));
  }

  if (cfg.costStuffCount && cfg.costStuffCount > 0 && cfg.stuffCategories.length > 0) {
    thingChildren.push(el('costStuffCount', cfg.costStuffCount));
    thingChildren.push(el('stuffCategories', cfg.stuffCategories.map((s) => el('li', s))));
  }
  if (cfg.costList.length > 0) {
    thingChildren.push(el('costList', cfg.costList.map((c) => el(c.thingDef, c.count))));
  }
  if (cfg.weaponTags.length > 0) {
    thingChildren.push(el('weaponTags', cfg.weaponTags.map((t) => el('li', t))));
  }
  thingChildren.push(
    el('weaponClasses', [el('li', cfg.subtype === 'ranged' ? 'RangedLight' : 'Melee')]),
  );
  if (cfg.researchPrerequisite) {
    thingChildren.push(
      el('recipeMaker', [el('researchPrerequisite', cfg.researchPrerequisite)]),
    );
  }

  if (cfg.subtype === 'ranged' && cfg.ranged) {
    const bulletDefName = `Bullet_${asset.defName}`;
    thingChildren.push(
      el('verbs', [
        el('li', [
          el('verbClass', 'Verb_Shoot'),
          el('hasStandardCommand', true),
          el('defaultProjectile', bulletDefName),
          el('warmupTime', cfg.ranged.warmupTime),
          el('range', cfg.ranged.range),
          el('burstShotCount', cfg.ranged.burstShotCount),
          el('ticksBetweenBurstShots', cfg.ranged.ticksBetweenBurstShots),
          el('soundCast', cfg.ranged.soundCast || 'Shot_AssaultRifle'),
          el('soundCastTail', 'GunTail_Medium'),
          el('muzzleFlashScale', 9),
        ]),
      ]),
    );

    const projTex = cfg.ranged.hasCustomProjectileTexture
      ? `${baseTex}_Projectile`
      : 'Things/Projectile/Bullet_Small';
    defs.push(
      el(
        'ThingDef',
        [
          el('defName', bulletDefName),
          el('label', `${asset.label}弹丸`),
          el('graphicData', [el('texPath', projTex), el('graphicClass', 'Graphic_Single')]),
          el('projectile', [
            el('damageDef', cfg.ranged.damageDef || 'Bullet'),
            el('damageAmountBase', cfg.ranged.damageAmount),
            el('armorPenetrationBase', cfg.ranged.armorPenetration),
            el('speed', cfg.ranged.projectileSpeed),
          ]),
        ],
        { ParentName: 'BaseBullet' },
      ),
    );
  }

  if (cfg.meleeTools.length > 0) {
    thingChildren.push(
      el(
        'tools',
        cfg.meleeTools.map((t) =>
          el('li', [
            el('label', t.label),
            el('capacities', t.capacities.map((c) => el('li', c))),
            el('power', t.power),
            el('cooldownTime', t.cooldownTime),
          ]),
        ),
      ),
    );
  }

  defs.unshift(el('ThingDef', thingChildren, { ParentName: cfg.parentName }));
  return defs;
}

function buildApparelDefs(asset: ModAsset<'apparel'>, modPrefix: string): XmlNode[] {
  const cfg = asset.config as ApparelConfig;
  const baseTex = getBaseTexPath(asset, modPrefix);
  const wornTex = `${baseTex}_Worn`;

  const graphicChildren: XmlNode[] = [
    el('texPath', baseTex),
    el('graphicClass', 'Graphic_Single'),
  ];
  if (asset.shaderType !== 'Cutout') graphicChildren.push(el('shaderType', asset.shaderType));
  if (!isWhite(asset.color) || asset.shaderType === 'CutoutComplex') {
    graphicChildren.push(el('color', formatRgb(asset.color)));
  }
  if (asset.shaderType === 'CutoutComplex' && !isWhite(asset.colorTwo)) {
    graphicChildren.push(el('colorTwo', formatRgb(asset.colorTwo)));
  }

  const apparelChildren: XmlNode[] = [
    el('bodyPartGroups', cfg.bodyPartGroups.map((g) => el('li', g))),
    el('wornGraphicPath', wornTex),
    el('layers', cfg.layers.map((l) => el('li', l))),
  ];
  if (cfg.useWornGraphicMask) apparelChildren.push(el('useWornGraphicMask', true));
  if (cfg.subtype === 'utility' && cfg.renderUtilityAsPack) {
    apparelChildren.push(el('renderUtilityAsPack', true));
  }
  const wornDraw = buildDrawDataNode('wornGraphicData', cfg.wornGraphicData);
  if (wornDraw) apparelChildren.push(wornDraw);
  if (cfg.tags.length > 0) {
    apparelChildren.push(el('tags', cfg.tags.map((t) => el('li', t))));
  }
  apparelChildren.push(
    el(
      'defaultOutfitTags',
      cfg.subtype === 'armor'
        ? [el('li', 'Soldier')]
        : [el('li', 'Worker'), el('li', 'Soldier')],
    ),
  );

  const thingChildren: XmlNode[] = [
    el('defName', asset.defName),
    el('label', asset.label),
    el('description', asset.description),
    el('graphicData', graphicChildren),
    el('statBases', [
      el('WorkToMake', cfg.workToMake),
      el('Mass', cfg.mass),
      el('ArmorRating_Sharp', cfg.armorSharp),
      el('ArmorRating_Blunt', cfg.armorBlunt),
      el('ArmorRating_Heat', cfg.armorHeat),
      el('Insulation_Cold', cfg.insulationCold),
      el('Insulation_Heat', cfg.insulationHeat),
    ]),
  ];

  if (cfg.costStuffCount && cfg.costStuffCount > 0 && cfg.stuffCategories.length > 0) {
    thingChildren.push(el('costStuffCount', cfg.costStuffCount));
    thingChildren.push(el('stuffCategories', cfg.stuffCategories.map((s) => el('li', s))));
  }
  if (cfg.costList.length > 0) {
    thingChildren.push(el('costList', cfg.costList.map((c) => el(c.thingDef, c.count))));
  }
  thingChildren.push(el('apparel', apparelChildren));
  if (cfg.researchPrerequisite) {
    thingChildren.push(el('recipeMaker', [el('researchPrerequisite', cfg.researchPrerequisite)]));
  }

  return [el('ThingDef', thingChildren, { ParentName: cfg.parentName })];
}

function buildBuildingDefs(asset: ModAsset<'building'>, modPrefix: string): XmlNode[] {
  const cfg = asset.config as BuildingConfig;
  const baseTex = getBaseTexPath(asset, modPrefix);
  const defs: XmlNode[] = [];

  const graphicChildren: XmlNode[] = [
    el('texPath', baseTex),
    el('graphicClass', asset.graphicClass),
    el('drawSize', formatVec2(cfg.drawSize)),
  ];
  if (asset.shaderType !== 'Cutout') graphicChildren.push(el('shaderType', asset.shaderType));
  if (!isWhite(asset.color) || asset.shaderType === 'CutoutComplex') {
    graphicChildren.push(el('color', formatRgb(asset.color)));
  }
  if (asset.shaderType === 'CutoutComplex' && !isWhite(asset.colorTwo)) {
    graphicChildren.push(el('colorTwo', formatRgb(asset.colorTwo)));
  }
  if (asset.graphicClass === 'Graphic_Linked') {
    graphicChildren.push(el('linkType', 'Basic'));
    graphicChildren.push(
      el('linkFlags', (cfg.linkFlags.length > 0 ? cfg.linkFlags : ['Wall', 'Rock']).map((f) => el('li', f))),
    );
  }

  const thingChildren: XmlNode[] = [
    el('defName', asset.defName),
    el('label', asset.label),
    el('description', asset.description),
  ];

  if (cfg.subtype === 'turret') {
    thingChildren.push(
      el('thingClass', 'Building_TurretGun'),
      el('drawerType', 'MapMeshAndRealTime'),
      el('tickerType', 'Normal'),
      el('stealable', false),
      el('pathCost', 50),
    );
    if (cfg.turret) {
      thingChildren.push(el('specialDisplayRadius', cfg.turret.range));
    }
  }

  thingChildren.push(
    el('graphicData', graphicChildren),
    el('size', formatVec2(cfg.size)),
    el('rotatable', cfg.rotatable),
    el('altitudeLayer', cfg.altitudeLayer),
    el('passability', cfg.passability),
    el('fillPercent', cfg.fillPercent),
    el('designationCategory', cfg.designationCategory),
  );

  if (cfg.hasCustomUiIcon) {
    thingChildren.push(el('uiIconPath', `${baseTex}_MenuIcon`));
  }

  thingChildren.push(
    el('statBases', [
      el('MaxHitPoints', cfg.maxHitPoints),
      el('WorkToBuild', cfg.workToBuild),
      el('Beauty', cfg.beauty),
      el('Flammability', cfg.flammability),
      ...(cfg.subtype === 'turret' ? [el('ShootingAccuracyTurret', 0.96)] : []),
    ]),
  );

  if (cfg.costStuffCount && cfg.costStuffCount > 0 && cfg.stuffCategories.length > 0) {
    thingChildren.push(el('costStuffCount', cfg.costStuffCount));
    thingChildren.push(el('stuffCategories', cfg.stuffCategories.map((s) => el('li', s))));
  }
  if (cfg.costList.length > 0) {
    thingChildren.push(el('costList', cfg.costList.map((c) => el(c.thingDef, c.count))));
  }

  const comps: XmlNode[] = [];
  if (cfg.powerConsumption && cfg.powerConsumption > 0) {
    comps.push(
      el(
        'li',
        [el('compClass', 'CompPowerTrader'), el('basePowerConsumption', cfg.powerConsumption)],
        { Class: 'CompProperties_Power' },
      ),
    );
    comps.push(el('li', undefined, { Class: 'CompProperties_Flickable' }));
  }
  if (comps.length > 0) {
    thingChildren.push(el('comps', comps));
  }

  if (cfg.subtype === 'turret' && cfg.turret) {
    const gunDefName = `Gun_${asset.defName}`;
    const bulletDefName = `Bullet_${asset.defName}`;
    thingChildren.push(
      el('building', [
        el('combatPower', 45),
        el('ai_combatDangerous', true),
        el('turretGunDef', gunDefName),
        el('turretTopDrawSize', cfg.turret.turretTopDrawSize),
        el('turretTopOffset', formatVec2(cfg.turret.turretTopOffset)),
        el('turretBurstWarmupTime', cfg.turret.warmupTime),
        el('turretBurstCooldownTime', cfg.turret.cooldownTime),
      ]),
    );

    defs.push(
      el(
        'ThingDef',
        [
          el('defName', gunDefName),
          el('label', `${asset.label}炮管`),
          el('description', `${asset.label}挂载的自动武器模块。`),
          el('graphicData', [
            el('texPath', `${baseTex}_TurretTop`),
            el('graphicClass', 'Graphic_Single'),
          ]),
          el('statBases', [el('RangedWeapon_Cooldown', cfg.turret.cooldownTime)]),
          el('verbs', [
            el('li', [
              el('verbClass', 'Verb_Shoot'),
              el('hasStandardCommand', true),
              el('defaultProjectile', bulletDefName),
              el('warmupTime', cfg.turret.warmupTime),
              el('range', cfg.turret.range),
              el('burstShotCount', cfg.turret.burstShotCount),
              el('ticksBetweenBurstShots', 8),
              el('soundCast', 'GunShotA'),
              el('soundCastTail', 'GunTail_Light'),
              el('muzzleFlashScale', 9),
            ]),
          ]),
        ],
        { ParentName: 'BaseWeaponTurret' },
      ),
    );

    defs.push(
      el(
        'ThingDef',
        [
          el('defName', bulletDefName),
          el('label', `${asset.label}弹丸`),
          el('graphicData', [
            el('texPath', 'Things/Projectile/Bullet_Small'),
            el('graphicClass', 'Graphic_Single'),
          ]),
          el('projectile', [
            el('damageDef', 'Bullet'),
            el('damageAmountBase', cfg.turret.damageAmount),
            el('armorPenetrationBase', cfg.turret.armorPenetration),
            el('speed', cfg.turret.projectileSpeed),
          ]),
        ],
        { ParentName: 'BaseBullet' },
      ),
    );
  }

  if (cfg.researchPrerequisite) {
    thingChildren.push(el('researchPrerequisites', [el('li', cfg.researchPrerequisite)]));
  }

  defs.unshift(el('ThingDef', thingChildren, { ParentName: cfg.parentName }));
  return defs;
}

function buildMechanoidDefs(asset: ModAsset<'mechanoid'>, modPrefix: string): XmlNode[] {
  const cfg = asset.config as MechanoidConfig;
  const baseTex = getBaseTexPath(asset, modPrefix);
  const defs: XmlNode[] = [];

  const raceChildren: XmlNode[] = [
    el('intelligence', 'ToolUser'),
    el('thinkTreeMain', 'Mechanoid'),
    el('body', cfg.bodyDef),
    el('baseBodySize', cfg.baseBodySize),
    el('baseHealthScale', cfg.baseHealthScale),
    el('mechWeightClass', cfg.mechWeightClass),
    el('mechFixedSkillLevel', cfg.mechFixedSkillLevel),
    el('soundMeleeHitPawn', 'Pawn_Melee_MechanoidBash_HitPawn'),
    el('soundMeleeHitBuilding', 'Pawn_Melee_MechanoidBash_HitBuilding'),
    el('soundMeleeMiss', 'Pawn_Melee_MechanoidBash_Miss'),
    el(
      'lifeStageAges',
      cfg.lifeStages.map((_, idx) =>
        el('li', [
          el('def', 'MechanoidFullyFormed'),
          el('minAge', idx === 0 ? 0 : idx * 50),
          el('soundWounded', 'Pawn_Mech_Scyther_Wounded'),
          el('soundDeath', 'Pawn_Mech_Scyther_Death'),
          el('soundCall', 'Pawn_Mech_Scyther_Call'),
        ]),
      ),
    ),
  ];

  if (cfg.enabledWorkTypes.length > 0) {
    raceChildren.push(
      el('mechEnabledWorkTypes', cfg.enabledWorkTypes.map((w) => el('li', w)), { Inherit: 'False' }),
    );
  }

  const thingChildren: XmlNode[] = [
    el('defName', asset.defName),
    el('label', asset.label),
    el('description', asset.description),
    el('statBases', [
      el('MoveSpeed', cfg.moveSpeed),
      el('ArmorRating_Sharp', cfg.armorSharp),
      el('ArmorRating_Blunt', cfg.armorBlunt),
      el('ArmorRating_Heat', cfg.armorHeat),
      el('BandwidthCost', cfg.bandwidthCost),
      el('MechEnergyUsageFactor', cfg.mechEnergyUsageFactor),
      el('WastepacksPerRecharge', cfg.wastepacksPerRecharge),
      el('WorkSpeedGlobal', cfg.workSpeedGlobal),
    ]),
    el('race', raceChildren),
    el('butcherProducts', [el('Steel', 15)]),
  ];

  if (cfg.meleeTools.length > 0) {
    thingChildren.push(
      el(
        'tools',
        cfg.meleeTools.map((t) =>
          el('li', [
            el('label', t.label),
            el('capacities', t.capacities.map((c) => el('li', c))),
            el('power', t.power),
            el('cooldownTime', t.cooldownTime),
          ]),
        ),
      ),
    );
  }

  defs.push(el('ThingDef', thingChildren, { ParentName: cfg.parentName || 'BaseMechanoid' }));

  const kindStages = cfg.lifeStages.map((stage, idx) => {
    const texPath = cfg.lifeStages.length === 1 ? baseTex : `${baseTex}_Stage${idx}`;
    const bgChildren: XmlNode[] = [
      el('texPath', texPath),
      el('graphicClass', 'Graphic_Multi'),
      el('drawSize', stage.drawSize),
    ];
    if (asset.shaderType !== 'Cutout') bgChildren.push(el('shaderType', asset.shaderType));
    if (!isWhite(stage.color) || asset.shaderType === 'CutoutComplex') {
      bgChildren.push(el('color', formatRgb(stage.color)));
    }
    if (asset.shaderType === 'CutoutComplex' && !isWhite(stage.colorTwo)) {
      bgChildren.push(el('colorTwo', formatRgb(stage.colorTwo)));
    }
    return el('li', [el('bodyGraphicData', bgChildren)]);
  });

  defs.push(
    el(
      'PawnKindDef',
      [
        el('defName', asset.defName),
        el('label', asset.label),
        el('race', asset.defName),
        el('combatPower', cfg.combatPower),
        el('isFighter', true),
        el('allowInMechClusters', false),
        el('lifeStages', kindStages),
      ],
      { ParentName: cfg.kindParentName || 'BaseMechanoidKind' },
    ),
  );

  if (cfg.gestation.enabled) {
    defs.push(
      el(
        'RecipeDef',
        [
          el('defName', `${asset.defName}_Gestate`),
          el('label', `孕育 ${asset.label}`),
          el('description', `在机械孕育舱中制造 ${asset.label}。`),
          el('gestationCycles', cfg.gestation.gestationCycles),
          el('workAmount', cfg.gestation.workAmount),
          ...(cfg.gestation.researchPrerequisite
            ? [el('researchPrerequisite', cfg.gestation.researchPrerequisite)]
            : []),
          el('recipeUsers', [el('li', cfg.gestation.gestator)]),
          el(
            'ingredients',
            cfg.gestation.ingredients.map((ing) =>
              el('li', [
                el('filter', [el('thingDefs', [el('li', ing.thingDef)])]),
                el('count', ing.count),
              ]),
            ),
            { Inherit: 'False' },
          ),
          el('products', [el(asset.defName, 1)]),
          el('descriptionHyperlinks', [el('ThingDef', asset.defName)]),
        ],
        { ParentName: cfg.recipeParentName || 'BaseMechanoidRecipe' },
      ),
    );
  }

  return defs;
}

function buildAnimalDefs(asset: ModAsset<'animal'>, modPrefix: string): XmlNode[] {
  const cfg = asset.config as AnimalConfig;
  const baseTex = getBaseTexPath(asset, modPrefix);

  const raceChildren: XmlNode[] = [
    el('body', cfg.bodyDef),
    el('baseBodySize', cfg.baseBodySize),
    el('baseHungerRate', 0.35),
    el('baseHealthScale', cfg.baseHealthScale),
    el('lifeExpectancy', cfg.lifeExpectancy),
    el('trainability', 'Intermediate'),
    el('herdAnimal', cfg.herdAnimal),
    el('predator', cfg.predator),
    el('foodType', cfg.foodType),
    el('meatLabel', cfg.meatLabel),
    el('leatherDef', 'Leather_Plain'),
    el(
      'lifeStageAges',
      cfg.lifeStages.map((st) => el('li', [el('def', st.def), el('minAge', st.minAge)])),
    ),
  ];

  if (cfg.wildBiomes.length > 0) {
    raceChildren.push(
      el(
        'wildBiomes',
        cfg.wildBiomes.map((b) => el(b.biome, b.commonality)),
      ),
    );
  }

  // RimWorld 1.6+ / 1.7 breaking change: Wildness moved from <race><wildness> into <statBases><Wildness>
  const thingChildren: XmlNode[] = [
    el('defName', asset.defName),
    el('label', asset.label),
    el('description', asset.description),
    el('statBases', [
      el('MoveSpeed', cfg.moveSpeed),
      el('Wildness', cfg.wildness),
      el('MarketValue', 260),
      el('ComfyTemperatureMin', -25),
      el('ComfyTemperatureMax', 45),
    ]),
    el('race', raceChildren),
  ];

  if (cfg.meleeTools.length > 0) {
    thingChildren.push(
      el(
        'tools',
        cfg.meleeTools.map((t) =>
          el('li', [
            el('label', t.label),
            el('capacities', t.capacities.map((c) => el('li', c))),
            el('power', t.power),
            el('cooldownTime', t.cooldownTime),
          ]),
        ),
      ),
    );
  }

  const kindStages = cfg.lifeStages.map((st) => {
    const stageTex = `${baseTex}_${st.def}`;
    const liChildren: XmlNode[] = [
      el('bodyGraphicData', [
        el('texPath', stageTex),
        el('graphicClass', 'Graphic_Multi'),
        el('drawSize', st.drawSize),
      ]),
      el('dessicatedBodyGraphicData', [
        el('texPath', 'Things/Pawn/Animal/Dessicated/CritterDessicatedMedium'),
        el('drawSize', st.drawSize),
      ]),
    ];
    if (st.hasFemaleVariant) {
      liChildren.push(
        el('femaleGraphicData', [
          el('texPath', `${stageTex}_Female`),
          el('graphicClass', 'Graphic_Multi'),
          el('drawSize', st.drawSize),
        ]),
      );
    }
    return el('li', liChildren);
  });

  return [
    el('ThingDef', thingChildren, { ParentName: cfg.parentName || 'AnimalThingBase' }),
    el(
      'PawnKindDef',
      [
        el('defName', asset.defName),
        el('label', asset.label),
        el('race', asset.defName),
        el('combatPower', cfg.combatPower),
        el('ecoSystemWeight', 0.5),
        el('lifeStages', kindStages),
      ],
      { ParentName: cfg.kindParentName || 'AnimalKindBase' },
    ),
  ];
}

function buildItemDefs(asset: ModAsset<'item'>, modPrefix: string): XmlNode[] {
  const cfg = asset.config as ItemConfig;
  const slots = getTextureSlots(asset, modPrefix);
  const xmlTexPath = slots[0]?.xmlTexPath ?? getBaseTexPath(asset, modPrefix);

  const graphicChildren: XmlNode[] = [
    el('texPath', xmlTexPath),
    el('graphicClass', asset.graphicClass),
  ];
  if (asset.shaderType !== 'Cutout') graphicChildren.push(el('shaderType', asset.shaderType));
  if (!isWhite(asset.color) || asset.shaderType === 'CutoutComplex') {
    graphicChildren.push(el('color', formatRgb(asset.color)));
  }
  if (asset.shaderType === 'CutoutComplex' && !isWhite(asset.colorTwo)) {
    graphicChildren.push(el('colorTwo', formatRgb(asset.colorTwo)));
  }

  const thingChildren: XmlNode[] = [
    el('defName', asset.defName),
    el('label', asset.label),
    el('description', asset.description),
    el('graphicData', graphicChildren),
    el('stackLimit', cfg.stackLimit),
    el('statBases', [
      el('Mass', cfg.mass),
      el('MarketValue', cfg.marketValue),
      el('Flammability', cfg.flammability),
      el('DeteriorationRate', cfg.deteriorationRate),
    ]),
  ];

  if (cfg.thingCategories.length > 0) {
    thingChildren.push(el('thingCategories', cfg.thingCategories.map((c) => el('li', c))));
  }

  return [el('ThingDef', thingChildren, { ParentName: cfg.parentName || 'ResourceBase' })];
}

export function generateAssetDefsXml(asset: ModAsset, project: ModProject): string {
  if (asset.customXmlOverride && asset.customXmlOverride.trim().length > 0) {
    return asset.customXmlOverride.trim() + '\n';
  }
  const modPrefix = getModPrefix(project);
  let defs: XmlNode[] = [];
  switch (asset.category) {
    case 'weapon':
      defs = buildWeaponDefs(asset as ModAsset<'weapon'>, modPrefix);
      break;
    case 'apparel':
      defs = buildApparelDefs(asset as ModAsset<'apparel'>, modPrefix);
      break;
    case 'building':
      defs = buildBuildingDefs(asset as ModAsset<'building'>, modPrefix);
      break;
    case 'mechanoid':
      defs = buildMechanoidDefs(asset as ModAsset<'mechanoid'>, modPrefix);
      break;
    case 'animal':
      defs = buildAnimalDefs(asset as ModAsset<'animal'>, modPrefix);
      break;
    case 'item':
      defs = buildItemDefs(asset as ModAsset<'item'>, modPrefix);
      break;
  }

  return serializeXmlDocument(el('Defs', defs));
}
