import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanRimWorldDirectory } from './scan-rimworld-catalog.js';

describe('scan-rimworld-catalog CLI', () => {
  it('scans a real RimWorld 1.7 Mod directory into a valid CatalogSnapshot v1', async () => {
    const legacyModDir = path.resolve(process.cwd(), 'legacy/Examples/MechForge_Scout');
    const snap = await scanRimWorldDirectory(legacyModDir);
    expect(snap.formatVersion).toBe(1);
    expect(snap.sourceModId).toBe('local.mechforge.sample');
    expect(snap.defs.length).toBeGreaterThanOrEqual(8);
    expect(snap.defs.some((d) => d.defName === 'MF_CustomHyrax')).toBe(true);
    expect(snap.defs.some((d) => d.abstractName === 'MF_CustomHyrax_Base_0')).toBe(true);
  });
});
