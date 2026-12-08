import JSZip from 'jszip';
import type { ModProject } from './types.js';

export interface ProjectArchivePayload {
  project: ModProject;
  sheets: unknown[];
  sources: Array<{ id: string; pngBytes: Uint8Array }>;
  masks: Array<{ key: string; pngBytes: Uint8Array }>;
  overrides: Array<{ key: string; pngBytes: Uint8Array }>;
  coverPngBytes?: Uint8Array | null;
}

/**
 * Packs a lossless MechForge v2 project archive (`.rwforge.zip`) containing
 * project JSON, sheet slice metadata, original source PNGs, custom masks, and cover art.
 */
export async function packProjectArchive(payload: ProjectArchivePayload): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('project.rwforge.json', JSON.stringify(payload.project, null, 2));
  zip.file('sheets.json', JSON.stringify(payload.sheets, null, 2));

  for (const src of payload.sources) {
    zip.file(`sources/${src.id}.png`, src.pngBytes, { binary: true });
  }
  for (const m of payload.masks) {
    zip.file(`masks/${encodeURIComponent(m.key)}.png`, m.pngBytes, { binary: true });
  }
  for (const ov of payload.overrides) {
    zip.file(`overrides/${encodeURIComponent(ov.key)}.png`, ov.pngBytes, { binary: true });
  }
  if (payload.coverPngBytes && payload.coverPngBytes.length > 0) {
    zip.file('cover.png', payload.coverPngBytes, { binary: true });
  }

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    platform: 'UNIX',
  });
}

/**
 * Unpacks a `.rwforge.zip` project archive back into structured project state + binary assets.
 */
export async function unpackProjectArchive(zipBytes: Uint8Array): Promise<ProjectArchivePayload> {
  const zip = await JSZip.loadAsync(zipBytes);
  const projectFile = zip.file('project.rwforge.json');
  if (!projectFile) {
    throw new Error('工程存档缺少 project.rwforge.json。');
  }
  const project = JSON.parse(await projectFile.async('string')) as ModProject;
  if (project.formatVersion !== 2) {
    throw new Error(`不支持的工程格式版本：${String(project.formatVersion)}`);
  }

  const sheetsFile = zip.file('sheets.json');
  const sheets = sheetsFile ? (JSON.parse(await sheetsFile.async('string')) as unknown[]) : [];

  const sources: Array<{ id: string; pngBytes: Uint8Array }> = [];
  const masks: Array<{ key: string; pngBytes: Uint8Array }> = [];
  const overrides: Array<{ key: string; pngBytes: Uint8Array }> = [];

  for (const [entryPath, file] of Object.entries(zip.files)) {
    if (file.dir) continue;
    if (entryPath.startsWith('sources/') && entryPath.endsWith('.png')) {
      const id = entryPath.slice('sources/'.length, -4);
      sources.push({ id, pngBytes: await file.async('uint8array') });
    } else if (entryPath.startsWith('masks/') && entryPath.endsWith('.png')) {
      const key = decodeURIComponent(entryPath.slice('masks/'.length, -4));
      masks.push({ key, pngBytes: await file.async('uint8array') });
    } else if (entryPath.startsWith('overrides/') && entryPath.endsWith('.png')) {
      const key = decodeURIComponent(entryPath.slice('overrides/'.length, -4));
      overrides.push({ key, pngBytes: await file.async('uint8array') });
    }
  }

  const coverFile = zip.file('cover.png');
  const coverPngBytes = coverFile ? await coverFile.async('uint8array') : null;

  return { project, sheets, sources, masks, overrides, coverPngBytes };
}
