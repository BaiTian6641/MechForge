import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  buildCatalogIndex,
  buildModFileTree,
  createDefaultAsset,
  createDefaultProject,
  exportModZip,
  generateAboutXml,
  generateAssetDefsXml,
  generateLoadFoldersXml,
  getTextureSlots,
  packProjectArchive,
  unpackProjectArchive,
  validateProject,
  type AssetCategory,
  type ModProject,
  type RenderedTextureAsset,
} from './index.js';

// Minimal valid 1x1 transparent PNG bytes
const VALID_1X1_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function makeDummyTexturesForProject(project: ModProject): RenderedTextureAsset[] {
  const prefix = project.metadata.packageId.split('.').pop() || 'MechForge';
  const result: RenderedTextureAsset[] = [];
  for (const asset of project.assets) {
    for (const slot of getTextureSlots(asset, prefix)) {
      if (slot.required) {
        result.push({
          relativePath: slot.relativeOutputPath,
          pngBytes: VALID_1X1_PNG,
          width: 256,
          height: 256,
        });
      }
    }
  }
  return result;
}

describe('@mechforge/rimworld-core (RimWorld 1.7)', () => {
  it('generates clean RimWorld 1.7 About.xml without DMS2 dependency for non-mechanoid mods', () => {
    const project: ModProject = {
      ...createDefaultProject(),
      assets: [createDefaultAsset('weapon'), createDefaultAsset('building')],
    };
    const about = generateAboutXml(project);
    expect(about).toContain('<li>1.7</li>');
    expect(about).not.toContain('Aoba.DeadManSwitch.Core');
    expect(about).not.toContain('AOBA.Framework');
    expect(about).not.toContain('Ludeon.RimWorld.Biotech');
    expect(generateLoadFoldersXml()).toContain('<v1.7>');
  });

  it('automatically adds vanilla Biotech dependency ONLY when mechanoid asset exists (still zero DMS2)', () => {
    const project = createDefaultProject();
    const about = generateAboutXml(project);
    expect(about).toContain('Ludeon.RimWorld.Biotech');
    expect(about).not.toContain('Aoba.DeadManSwitch.Core');
    expect(about).not.toContain('AOBA.Framework');
  });

  it('places equippedAngleOffset as direct child of ThingDef with weaponClasses and soundInteract', () => {
    const project = createDefaultProject();
    const weapon = createDefaultAsset('weapon', 'MF_Katana', '脉冲太刀');
    weapon.config.equippedAngleOffset = -45;
    const xml = generateAssetDefsXml(weapon, project);
    expect(xml).toContain('</graphicData>\n    <soundInteract>Interact_Rifle</soundInteract>\n    <statBases>');
    expect(xml).toContain('\n    <equippedAngleOffset>-45</equippedAngleOffset>');
    expect(xml).toContain('<weaponClasses>\n      <li>RangedLight</li>\n    </weaponClasses>');
    expect(xml).toContain('ParentName="BaseBullet"');
  });

  it('emits RimWorld 1.7 compliant Mechanoid, Animal (statBases/Wildness + dessicated), and Turret XMLs', () => {
    const project = createDefaultProject();

    const mech = createDefaultAsset('mechanoid', 'MF_AuditBot');
    const mechXml = generateAssetDefsXml(mech, project);
    expect(mechXml).toContain('<intelligence>ToolUser</intelligence>');
    expect(mechXml).toContain('<thinkTreeMain>Mechanoid</thinkTreeMain>');
    expect(mechXml).toContain('<def>MechanoidFullyFormed</def>');
    expect(mechXml).toContain('<butcherProducts>');
    expect(mechXml).toContain('<allowInMechClusters>false</allowInMechClusters>');

    const animal = createDefaultAsset('animal', 'MF_AuditLynx');
    const animalXml = generateAssetDefsXml(animal, project);
    // RimWorld 1.6+/1.7: Wildness MUST live under <statBases>, NEVER <race><wildness>
    expect(animalXml).toContain('<Wildness>0.55</Wildness>');
    expect(animalXml).not.toContain('<wildness>');
    expect(animalXml).toContain('<dessicatedBodyGraphicData>');
    expect(animalXml).toContain('<trainability>Intermediate</trainability>');

    const turret = createDefaultAsset('building', 'MF_AuditTurret');
    const turretXml = generateAssetDefsXml(turret, project);
    expect(turretXml).toContain('<thingClass>Building_TurretGun</thingClass>');
    expect(turretXml).toContain('<drawerType>MapMeshAndRealTime</drawerType>');
    expect(turretXml).toContain('<tickerType>Normal</tickerType>');
    expect(turretXml).toContain('<ShootingAccuracyTurret>0.96</ShootingAccuracyTurret>');
    expect(turretXml).toContain('ParentName="BaseWeaponTurret"');
  });

  it('catches RimWorld 1.6+/1.7 breaking XML pitfalls with V09 linter on custom overrides', () => {
    const animal = createDefaultAsset('animal', 'MF_BadLegacyAnimal');
    animal.customXmlOverride = `<Defs><ThingDef ParentName="AnimalThingBase"><defName>MF_BadLegacyAnimal</defName><graphicData><texPath>Foo/Bar_south_m</texPath><equippedAngleOffset>-45</equippedAngleOffset></graphicData><race><wildness>0.5</wildness></race></ThingDef></Defs>`;
    const project: ModProject = { ...createDefaultProject(), assets: [animal] };
    const findings = validateProject(project, { requireTextures: false });
    expect(findings.some((f) => f.code === 'V09' && f.level === 'error' && f.message.includes('wildness'))).toBe(true);
    expect(findings.some((f) => f.code === 'V09' && f.level === 'error' && f.message.includes('equippedAngleOffset'))).toBe(true);
    expect(findings.some((f) => f.code === 'V09' && f.level === 'warning' && f.message.includes('_southm'))).toBe(true);
  });

  it('roundtrips lossless .rwforge.zip project archive with sources, masks, overrides, and cover', async () => {
    const project = createDefaultProject();
    const packed = await packProjectArchive({
      project,
      sheets: [{ id: 'sh1', fileName: 'demo.png', width: 256, height: 256, slices: [] }],
      sources: [{ id: 'sh1', pngBytes: VALID_1X1_PNG }],
      masks: [{ key: 'mch1::mech.stage0.south_m', pngBytes: VALID_1X1_PNG }],
      overrides: [{ key: 'mch1::mech.stage0.south', pngBytes: VALID_1X1_PNG }],
      coverPngBytes: VALID_1X1_PNG,
    });
    const unpacked = await unpackProjectArchive(packed);
    expect(unpacked.project.metadata.packageId).toBe(project.metadata.packageId);
    expect(unpacked.sheets).toHaveLength(1);
    expect(unpacked.sources[0]?.pngBytes).toEqual(VALID_1X1_PNG);
    expect(unpacked.masks[0]?.key).toBe('mch1::mech.stage0.south_m');
    expect(unpacked.overrides[0]?.key).toBe('mch1::mech.stage0.south');
    expect(unpacked.coverPngBytes).toEqual(VALID_1X1_PNG);
  });

  it('uses RimWorld _southm.png (no extra underscore) for CutoutComplex Graphic_Multi masks', () => {
    const mech = createDefaultAsset('mechanoid', 'MF_DroneA');
    const slots = getTextureSlots(mech, 'studio');
    const southMask = slots.find((s) => s.id === 'mech.stage0.south_m');
    expect(southMask).toBeDefined();
    expect(southMask!.relativeOutputPath).toMatch(/_southm\.png$/);
    expect(southMask!.relativeOutputPath).not.toMatch(/_south_m\.png$/);
  });

  it('fixes v0.1 bypass bug: rejects Graphic_Multi when east/north exist but south is missing', () => {
    const mech = createDefaultAsset('mechanoid', 'MF_NoSouth');
    mech.shaderType = 'Cutout';
    const project: ModProject = { ...createDefaultProject(), assets: [mech] };
    const slots = getTextureSlots(mech, 'studio');
    const eastAndNorthOnly: RenderedTextureAsset[] = slots
      .filter((s) => s.direction === 'east' || s.direction === 'north')
      .map((s) => ({ relativePath: s.relativeOutputPath, pngBytes: VALID_1X1_PNG, width: 256, height: 256 }));

    const findings = validateProject(project, { renderedTextures: eastAndNorthOnly, requireTextures: true });
    expect(findings.some((f) => f.level === 'error' && f.code === 'V03' && f.message.includes('南向'))).toBe(true);
  });

  it('rejects ThingDef ending with digits and path traversal / hidden macOS filenames', () => {
    const bad = createDefaultAsset('weapon', 'MF_Rifle99');
    const project: ModProject = { ...createDefaultProject(), assets: [bad] };
    const findings = validateProject(project, {
      renderedTextures: [
        { relativePath: '../escape.png', pngBytes: VALID_1X1_PNG, width: 64, height: 64 },
        { relativePath: 'studio/._MF_Rifle99.png', pngBytes: VALID_1X1_PNG, width: 64, height: 64 },
      ],
      requireTextures: false,
    });
    expect(findings.some((f) => f.code === 'V02' && f.level === 'error')).toBe(true);
    expect(findings.filter((f) => f.code === 'V06' && f.level === 'error').length).toBeGreaterThanOrEqual(2);
  });

  it('exports a clean, valid RimWorld 1.7 Mod ZIP covering all 6 categories', async () => {
    const categories: AssetCategory[] = ['weapon', 'apparel', 'building', 'mechanoid', 'animal', 'item'];
    const project: ModProject = {
      ...createDefaultProject(),
      assets: categories.map((cat) => createDefaultAsset(cat)),
    };
    const textures = makeDummyTexturesForProject(project);
    const tree = buildModFileTree(project, textures, VALID_1X1_PNG);
    expect(tree.manifest.files).toContain('About/About.xml');
    expect(tree.manifest.files).toContain('About/Preview.png');
    expect(tree.manifest.files).toContain('LoadFolders.xml');
    // Must never bundle project JSON or local paths
    expect(tree.manifest.files.some((f) => f.endsWith('.json'))).toBe(false);

    const exported = await exportModZip(project, textures, VALID_1X1_PNG);
    expect(exported.zipBytes.length).toBeGreaterThan(200);

    const reloaded = await JSZip.loadAsync(exported.zipBytes);
    const names = Object.keys(reloaded.files);
    expect(names.some((n) => n.endsWith('About/About.xml'))).toBe(true);
    expect(names.some((n) => n.endsWith('1.7/Defs/Weapons/MF_PulseCarbine.xml'))).toBe(true);
    expect(names.some((n) => n.endsWith('1.7/Defs/Apparel/MF_TacticalRig.xml'))).toBe(true);
    expect(names.some((n) => n.endsWith('1.7/Defs/Buildings/MF_AutoTurret.xml'))).toBe(true);
    expect(names.some((n) => n.endsWith('1.7/Defs/Mechanoids/MF_ScoutDrone.xml'))).toBe(true);
    expect(names.some((n) => n.endsWith('1.7/Defs/Animals/MF_FrostLynx.xml'))).toBe(true);
    expect(names.some((n) => n.endsWith('1.7/Defs/Items/MF_AlloyIngot.xml'))).toBe(true);
  });

  it('merges optional offline CatalogSnapshot into built-in 1.7 registry', () => {
    const idx = buildCatalogIndex([
      {
        formatVersion: 1,
        name: 'Custom External Pack',
        sourceModId: 'example.custom.pack',
        capturedAt: '2026-12-08T00:00:00Z',
        defs: [{ defType: 'BodyDef', defName: 'Custom_Hexapod' }],
      },
    ]);
    expect(idx.loadedMods).toContain('example.custom.pack');
    expect(idx.defNamesByType['BodyDef']?.has('Custom_Hexapod')).toBe(true);
  });
});
