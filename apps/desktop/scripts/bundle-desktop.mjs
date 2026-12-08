import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(DESKTOP_ROOT, '../..');
const DIST_DIR = path.join(DESKTOP_ROOT, 'dist');

async function copyDir(src, dst) {
  await fs.mkdir(dst, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      await copyDir(s, d);
    } else {
      await fs.copyFile(s, d);
    }
  }
}

await fs.rm(DIST_DIR, { recursive: true, force: true });
await fs.mkdir(DIST_DIR, { recursive: true });

// Bundle main process + embedded Fastify server + rimworld-core into one clean CJS file
await esbuild.build({
  entryPoints: [path.join(DESKTOP_ROOT, 'src/main.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(DIST_DIR, 'main.cjs'),
  external: ['electron', 'sharp'],
  define: {
    'import.meta.url': '""',
  },
  sourcemap: false,
  logLevel: 'info',
});

// Bundle sandboxed preload bridge
await esbuild.build({
  entryPoints: [path.join(DESKTOP_ROOT, 'src/preload.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(DIST_DIR, 'preload.cjs'),
  external: ['electron'],
  sourcemap: false,
  logLevel: 'info',
});

// Copy pre-built apps/web/dist and fixtures into apps/desktop/dist
const webDist = path.join(REPO_ROOT, 'apps/web/dist');
await copyDir(webDist, path.join(DIST_DIR, 'web'));
await copyDir(path.join(REPO_ROOT, 'fixtures'), path.join(DIST_DIR, 'fixtures'));

console.log('Desktop bundle ready at', DIST_DIR);
