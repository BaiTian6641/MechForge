import JSZip from 'jszip';
import { CATEGORY_LABELS } from './catalog.js';
import { sanitizePathSegment } from './slots.js';
import type {
  ExportManifest,
  ModProject,
  RenderedTextureAsset,
  ValidationFinding,
} from './types.js';
import { isForbiddenPath, isValidPngBytes, validateProject } from './validator.js';
import {
  computeModDependencies,
  generateAboutXml,
  generateAssetDefsXml,
  generateLoadFoldersXml,
} from './xml.js';

export interface ModExportBundle {
  modFolderName: string;
  files: Map<string, string | Uint8Array>;
  manifest: ExportManifest;
}

export interface ModZipExportResult {
  zipBytes: Uint8Array;
  fileName: string;
  manifest: ExportManifest;
}

/**
 * Builds a clean, player-ready RimWorld 1.7 Mod file tree in memory.
 * Never bundles project source files, local disk paths, or OS hidden files.
 */
export function buildModFileTree(
  project: ModProject,
  renderedTextures: RenderedTextureAsset[],
  previewPng?: Uint8Array,
  opts: { allowDraftWithoutTextures?: boolean } = {},
): ModExportBundle {
  const projectForValidation: ModProject = {
    ...project,
    metadata: {
      ...project.metadata,
      hasPreviewImage: Boolean(previewPng && previewPng.length > 0) || project.metadata.hasPreviewImage,
    },
  };

  const findings = validateProject(projectForValidation, {
    renderedTextures,
    requireTextures: !opts.allowDraftWithoutTextures,
  });

  const errors = findings.filter((f) => f.level === 'error');
  if (errors.length > 0) {
    throw new Error(
      `静态校验未通过（${errors.length} 项错误）：\n` +
        errors.map((e) => `[${e.code}] ${e.message}`).join('\n'),
    );
  }

  const modFolderName = sanitizePathSegment(project.metadata.packageId.replace(/\./g, '_'));
  const files = new Map<string, string | Uint8Array>();

  files.set('About/About.xml', generateAboutXml(projectForValidation));
  files.set('LoadFolders.xml', generateLoadFoldersXml());

  if (previewPng && previewPng.length > 0) {
    if (!isValidPngBytes(previewPng)) {
      throw new Error('About/Preview.png 数据不是有效的 PNG 文件。');
    }
    files.set('About/Preview.png', previewPng);
  }

  for (const asset of project.assets) {
    const folder = CATEGORY_LABELS[asset.category].folder;
    const defFilePath = `1.7/Defs/${folder}/${sanitizePathSegment(asset.defName)}.xml`;
    files.set(defFilePath, generateAssetDefsXml(asset, projectForValidation));
  }

  // Only emit textures that pass path hygiene
  for (const tex of renderedTextures) {
    if (isForbiddenPath(tex.relativePath)) {
      throw new Error(`非法贴图路径：${tex.relativePath}`);
    }
    files.set(`1.7/Textures/${tex.relativePath}`, tex.pngBytes);
  }

  const manifest: ExportManifest = {
    targetVersion: '1.7',
    packageId: project.metadata.packageId,
    modFolderName,
    files: [...files.keys()].sort(),
    dependencies: computeModDependencies(project).map((d) => d.packageId),
    findings,
  };

  return { modFolderName, files, manifest };
}

/**
 * Exports a clean UTF-8 ZIP archive containing `<modFolderName>/...` ready to extract into RimWorld/Mods.
 */
export async function exportModZip(
  project: ModProject,
  renderedTextures: RenderedTextureAsset[],
  previewPng?: Uint8Array,
  opts: { allowDraftWithoutTextures?: boolean } = {},
): Promise<ModZipExportResult> {
  const bundle = buildModFileTree(project, renderedTextures, previewPng, opts);
  const zip = new JSZip();
  const rootFolder = zip.folder(bundle.modFolderName);
  if (!rootFolder) {
    throw new Error('无法初始化 ZIP 根目录。');
  }

  for (const [relPath, content] of bundle.files.entries()) {
    if (isForbiddenPath(relPath)) continue;
    rootFolder.file(relPath, content, { binary: content instanceof Uint8Array });
  }

  const zipBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    platform: 'UNIX',
  });

  return {
    zipBytes,
    fileName: `${bundle.modFolderName}_RW17.zip`,
    manifest: bundle.manifest,
  };
}

export function summarizeFindings(findings: ValidationFinding[]): {
  errors: number;
  warnings: number;
  infos: number;
} {
  let errors = 0;
  let warnings = 0;
  let infos = 0;
  for (const f of findings) {
    if (f.level === 'error') errors++;
    else if (f.level === 'warning') warnings++;
    else infos++;
  }
  return { errors, warnings, infos };
}
