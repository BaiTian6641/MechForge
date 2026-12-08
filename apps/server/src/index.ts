import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import sharp from 'sharp';
import {
  buildModFileTree,
  exportModZip,
  sanitizePathSegment,
  validateProject,
  type CatalogSnapshot,
  type ModProject,
  type RenderedTextureAsset,
} from '@mechforge/rimworld-core';

const SERVER_DIR =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SERVER_DIR, '../../..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'fixtures');
const EXPORTS_DIR = path.join(REPO_ROOT, 'exports');

export interface ServerOptions {
  fixturesDir?: string;
  exportsDir?: string;
  /** When provided (e.g., in Electron desktop mode), serves built apps/web/dist static assets */
  webDistDir?: string;
  /** Allows exporting directly into a user-chosen native OS directory (desktop mode only) */
  allowCustomExportDir?: boolean;
}

interface ExportTexturePayload {
  relativePath: string;
  base64Png: string;
  width: number;
  height: number;
}

interface ExportRequestBody {
  project: ModProject;
  textures: ExportTexturePayload[];
  previewBase64Png?: string;
  allowDraftWithoutTextures?: boolean;
  /** Optional desktop-chosen directory (only honored when allowCustomExportDir is enabled) */
  targetDir?: string;
}

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

interface SaveProjectBody {
  projectName: string;
  project: ModProject;
  sources: Array<{ id: string; fileName: string; base64Png: string }>;
}

export async function createServer(options: ServerOptions = {}): Promise<FastifyInstance> {
  const fixturesDir = options.fixturesDir ?? FIXTURES_DIR;
  const exportsDir = options.exportsDir ?? EXPORTS_DIR;

  const app = Fastify({
    logger: false,
    bodyLimit: 80 * 1024 * 1024, // 80 MB for multi-view high-res sheets
  });

  await app.register(cors, { origin: true });

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'mechforge-server',
    version: '2.0.0-alpha.1',
    targetRimWorldVersion: '1.7',
    sharpVersion: sharp.versions.sharp,
  }));

  app.get('/api/fixtures', async () => {
    try {
      const files = await fs.readdir(fixturesDir);
      const pngs = files.filter((f) => f.endsWith('.png') && !f.startsWith('._')).sort();
      return { fixtures: pngs.map((name) => ({ name, url: `/api/fixtures/${encodeURIComponent(name)}` })) };
    } catch {
      return { fixtures: [] };
    }
  });

  app.get<{ Params: { name: string } }>('/api/fixtures/:name', async (req, reply) => {
    const safeName = path.basename(req.params.name);
    if (!safeName.endsWith('.png') || safeName.startsWith('._')) {
      return reply.code(400).send({ error: 'Invalid fixture filename' });
    }
    const target = path.join(fixturesDir, safeName);
    try {
      const data = await fs.readFile(target);
      return reply.type('image/png').send(data);
    } catch {
      return reply.code(404).send({ error: 'Fixture not found' });
    }
  });

  app.post<{ Body: ExportRequestBody }>('/api/validate', async (req) => {
    const { project, textures = [], allowDraftWithoutTextures } = req.body;
    const rendered: RenderedTextureAsset[] = textures.map((t) => ({
      relativePath: t.relativePath,
      pngBytes: new Uint8Array(Buffer.from(t.base64Png, 'base64')),
      width: t.width,
      height: t.height,
    }));
    const findings = validateProject(project, {
      renderedTextures: rendered,
      requireTextures: !allowDraftWithoutTextures,
    });
    return { findings };
  });

  app.post<{ Body: ExportRequestBody }>('/api/export-local', async (req, reply) => {
    const { project, textures = [], previewBase64Png, allowDraftWithoutTextures } = req.body;
    const rendered: RenderedTextureAsset[] = [];

    for (const tex of textures) {
      const raw = Buffer.from(tex.base64Png, 'base64');
      // Run through sharp to guarantee clean 32-bit RGBA PNG with optimal lossless compression
      const optimized = await sharp(raw).ensureAlpha().png({ compressionLevel: 9 }).toBuffer();
      const meta = await sharp(optimized).metadata();
      rendered.push({
        relativePath: tex.relativePath,
        pngBytes: new Uint8Array(optimized),
        width: meta.width ?? tex.width,
        height: meta.height ?? tex.height,
      });
    }

    let previewPng: Uint8Array | undefined;
    if (previewBase64Png) {
      const rawPrev = Buffer.from(previewBase64Png, 'base64');
      const optPrev = await sharp(rawPrev)
        .resize(640, 360, { fit: 'cover' })
        .png({ compressionLevel: 9 })
        .toBuffer();
      previewPng = new Uint8Array(optPrev);
    }

    try {
      const bundle = buildModFileTree(project, rendered, previewPng, { allowDraftWithoutTextures });
      const zipRes = await exportModZip(project, rendered, previewPng, { allowDraftWithoutTextures });

      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const baseExportRoot =
        options.allowCustomExportDir && req.body.targetDir && path.isAbsolute(req.body.targetDir)
          ? path.resolve(req.body.targetDir)
          : exportsDir;
      const outFolder = path.join(baseExportRoot, `${bundle.modFolderName}_${stamp}`);
      await fs.mkdir(outFolder, { recursive: true });

      for (const [relPath, content] of bundle.files.entries()) {
        const fullPath = path.join(outFolder, relPath);
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, content);
      }

      const zipPath = `${outFolder}.zip`;
      await fs.writeFile(zipPath, zipRes.zipBytes);

      return {
        ok: true,
        folderPath: outFolder,
        zipPath,
        fileName: zipRes.fileName,
        manifest: zipRes.manifest,
      };
    } catch (err) {
      return reply.code(400).send({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post<{ Body: SaveProjectBody }>('/api/projects/save', async (req) => {
    const safeName = sanitizePathSegment(req.body.projectName || req.body.project.metadata.packageId);
    const projDir = path.join(exportsDir, 'projects', safeName);
    const srcDir = path.join(projDir, 'sources');
    await fs.mkdir(srcDir, { recursive: true });
    await fs.writeFile(
      path.join(projDir, 'project.rwforge.json'),
      JSON.stringify(req.body.project, null, 2),
      'utf-8',
    );
    for (const s of req.body.sources ?? []) {
      const safeFile = `${sanitizePathSegment(s.id)}_${path.basename(s.fileName).replace(/[^A-Za-z0-9._-]/g, '_')}`;
      await fs.writeFile(path.join(srcDir, safeFile), Buffer.from(s.base64Png, 'base64'));
    }
    return { ok: true, projectDir: projDir };
  });

  app.post<{ Body: CatalogSnapshot }>('/api/catalog/validate', async (req, reply) => {
    const snap = req.body;
    if (!snap || snap.formatVersion !== 1 || !snap.sourceModId || !Array.isArray(snap.defs)) {
      return reply.code(400).send({
        ok: false,
        error: 'CatalogSnapshot 格式无效，需满足 formatVersion=1 且包含 sourceModId 与 defs 数组。',
      });
    }
    return { ok: true, defCount: snap.defs.length, sourceModId: snap.sourceModId };
  });

  // Optional static SPA hosting for Electron / standalone desktop builds
  if (options.webDistDir) {
    const resolvedDist = path.resolve(options.webDistDir);
    app.get('/*', async (req, reply) => {
      const rawUrl = (req.url || '/').split('?')[0] || '/';
      if (rawUrl.startsWith('/api/')) {
        return reply.code(404).send({ error: 'API route not found' });
      }
      const cleanRel = rawUrl === '/' ? 'index.html' : decodeURIComponent(rawUrl).replace(/^\/+/, '');
      const candidate = path.resolve(resolvedDist, cleanRel);
      if (!candidate.startsWith(resolvedDist + path.sep) && candidate !== resolvedDist) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile()) {
          const ext = path.extname(candidate).toLowerCase();
          return reply.type(MIME_BY_EXT[ext] ?? 'application/octet-stream').send(await fs.readFile(candidate));
        }
      } catch {
        // Fall back to index.html for SPA routes
      }
      const indexHtml = await fs.readFile(path.join(resolvedDist, 'index.html'));
      return reply.type('text/html; charset=utf-8').send(indexHtml);
    });
  }

  return app;
}

const isMain =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]!) === fileURLToPath(import.meta.url);
if (isMain) {
  void (async () => {
    const port = Number(process.env.PORT ?? 4317);
    const host = process.env.HOST ?? '127.0.0.1';
    const app = await createServer();
    await app.listen({ port, host });
    console.log(`MechForge server listening on http://${host}:${port}`);
  })();
}
