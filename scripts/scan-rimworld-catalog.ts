import fs from 'node:fs/promises';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import type { CatalogDefEntry, CatalogSnapshot } from '../packages/rimworld-core/src/index.js';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  isArray: (_name, jpath) => jpath.split('.').length === 2,
});

async function walkXmlFiles(dir: string, out: string[] = []): Promise<string[]> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walkXmlFiles(full, out);
    } else if (entry.name.toLowerCase().endsWith('.xml')) {
      out.push(full);
    }
  }
  return out;
}

export async function scanRimWorldDirectory(targetDir: string): Promise<CatalogSnapshot> {
  const absDir = path.resolve(targetDir);
  let modName = path.basename(absDir);
  let sourceModId = `local.scanned.${modName.replace(/[^A-Za-z0-9_]/g, '_').toLowerCase()}`;

  // Try reading About/About.xml if scanning a Mod folder
  try {
    const aboutText = await fs.readFile(path.join(absDir, 'About', 'About.xml'), 'utf-8');
    const parsedAbout = parser.parse(aboutText) as { ModMetaData?: { name?: string; packageId?: string } };
    if (parsedAbout.ModMetaData?.name) modName = String(parsedAbout.ModMetaData.name);
    if (parsedAbout.ModMetaData?.packageId) sourceModId = String(parsedAbout.ModMetaData.packageId);
  } catch {
    // Plain Defs folder or game Data folder
  }

  const candidateDirs = [
    path.join(absDir, '1.7', 'Defs'),
    path.join(absDir, 'Defs'),
    absDir,
  ];
  const xmlFiles = new Set<string>();
  for (const dir of candidateDirs) {
    const found = await walkXmlFiles(dir);
    for (const f of found) {
      if (f.includes(`${path.sep}Defs${path.sep}`)) xmlFiles.add(f);
    }
    if (xmlFiles.size > 0) break;
  }

  const defs: CatalogDefEntry[] = [];
  for (const file of xmlFiles) {
    try {
      const content = await fs.readFile(file, 'utf-8');
      const parsed = parser.parse(content) as { Defs?: Record<string, unknown> };
      if (!parsed.Defs || typeof parsed.Defs !== 'object') continue;
      for (const [defType, rawNodes] of Object.entries(parsed.Defs)) {
        if (defType.startsWith('@_') || defType === '#text') continue;
        const list = Array.isArray(rawNodes) ? rawNodes : [rawNodes];
        for (const item of list) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const defName = typeof rec.defName === 'string' ? rec.defName : undefined;
          const abstractName = typeof rec['@_Name'] === 'string' ? rec['@_Name'] : undefined;
          const parentName = typeof rec['@_ParentName'] === 'string' ? rec['@_ParentName'] : undefined;
          const label = typeof rec.label === 'string' ? rec.label : undefined;
          if (defName || abstractName) {
            defs.push({ defType, defName, abstractName, parentName, label });
          }
        }
      }
    } catch {
      // Skip malformed external XML files gracefully
    }
  }

  return {
    formatVersion: 1,
    name: modName,
    sourceModId,
    capturedAt: new Date().toISOString(),
    defs,
  };
}

// CLI entrypoint
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('scan-rimworld-catalog.ts')) {
  const inputDir = process.argv[2];
  const outFlagIdx = process.argv.indexOf('-o');
  const outPath = outFlagIdx >= 0 ? process.argv[outFlagIdx + 1] : undefined;
  if (!inputDir) {
    console.error('用法: npx tsx scripts/scan-rimworld-catalog.ts <RimWorld或Mod目录> [-o output.catalog.json]');
    process.exit(1);
  }
  const snapshot = await scanRimWorldDirectory(inputDir);
  const json = JSON.stringify(snapshot, null, 2);
  if (outPath) {
    await fs.writeFile(outPath, json, 'utf-8');
    console.log(`已扫描 ${snapshot.defs.length} 个定义 → ${outPath} (sourceModId=${snapshot.sourceModId})`);
  } else {
    console.log(json);
  }
}
