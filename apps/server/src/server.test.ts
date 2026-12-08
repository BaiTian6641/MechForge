import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDefaultAsset, createDefaultProject, getTextureSlots } from '@mechforge/rimworld-core';
import { createServer } from './index.js';

describe('@mechforge/server API', () => {
  it('serves health, fixture list, and exports a sharp-optimized RimWorld 1.7 Mod folder + ZIP', async () => {
    const tmpExports = await fs.mkdtemp(path.join(os.tmpdir(), 'mechforge-srv-'));
    const app = await createServer({ exportsDir: tmpExports });

    try {
      const health = await app.inject({ method: 'GET', url: '/api/health' });
      expect(health.statusCode).toBe(200);
      expect(health.json()).toMatchObject({ status: 'ok', targetRimWorldVersion: '1.7' });

      const fixtures = await app.inject({ method: 'GET', url: '/api/fixtures' });
      expect(fixtures.statusCode).toBe(200);
      expect(fixtures.json().fixtures.length).toBeGreaterThanOrEqual(5);

      const weaponPng = await app.inject({
        method: 'GET',
        url: '/api/fixtures/weapons_sheet_2x2.png',
      });
      expect(weaponPng.statusCode).toBe(200);

      const weapon = createDefaultAsset('weapon', 'MF_ServerGun', '服务端导出的步枪');
      weapon.shaderType = 'Cutout';
      const project = { ...createDefaultProject(), assets: [weapon] };
      const slot = getTextureSlots(weapon, 'studio')[0]!;

      const res = await app.inject({
        method: 'POST',
        url: '/api/export-local',
        payload: {
          project,
          textures: [
            {
              relativePath: slot.relativeOutputPath,
              base64Png: weaponPng.rawPayload.toString('base64'),
              width: 512,
              height: 512,
            },
          ],
          previewBase64Png: weaponPng.rawPayload.toString('base64'),
        },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.ok).toBe(true);
      expect(body.manifest.files).toContain('About/About.xml');
      expect(body.manifest.files).toContain('About/Preview.png');

      const statZip = await fs.stat(body.zipPath);
      expect(statZip.size).toBeGreaterThan(500);

      // Test /api/projects/save persistence
      const saveRes = await app.inject({
        method: 'POST',
        url: '/api/projects/save',
        payload: {
          projectName: 'UnitTestProj',
          project,
          sources: [{ id: 'sh1', fileName: 'weapons_sheet_2x2.png', base64Png: weaponPng.rawPayload.toString('base64') }],
        },
      });
      expect(saveRes.statusCode).toBe(200);
      expect(saveRes.json().ok).toBe(true);

      // Test /api/catalog/validate (valid + malformed 400)
      const catOk = await app.inject({
        method: 'POST',
        url: '/api/catalog/validate',
        payload: { formatVersion: 1, name: 'Test', sourceModId: 'test.mod', capturedAt: '2026-12-08', defs: [] },
      });
      expect(catOk.statusCode).toBe(200);

      const catBad = await app.inject({
        method: 'POST',
        url: '/api/catalog/validate',
        payload: { formatVersion: 99 },
      });
      expect(catBad.statusCode).toBe(400);

      // Test /api/export-local rejects invalid ThingDef ending with digit (400)
      const invalidWeapon = createDefaultAsset('weapon', 'MF_Bad999');
      const badExport = await app.inject({
        method: 'POST',
        url: '/api/export-local',
        payload: { project: { ...project, assets: [invalidWeapon] }, textures: [] },
      });
      expect(badExport.statusCode).toBe(400);
    } finally {
      await app.close();
      await fs.rm(tmpExports, { recursive: true, force: true });
    }
  });

  it('serves built web SPA assets and honors custom targetDir in desktop mode', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'mechforge-desk-'));
    const fakeDist = path.join(tmpRoot, 'web');
    const customTarget = path.join(tmpRoot, 'custom-mods');
    await fs.mkdir(fakeDist, { recursive: true });
    await fs.writeFile(path.join(fakeDist, 'index.html'), '<!doctype html><html><body>MechForge Desktop</body></html>');

    const app = await createServer({
      webDistDir: fakeDist,
      exportsDir: tmpRoot,
      allowCustomExportDir: true,
    });

    try {
      const rootHtml = await app.inject({ method: 'GET', url: '/' });
      expect(rootHtml.statusCode).toBe(200);
      expect(rootHtml.headers['content-type']).toContain('text/html');
      expect(rootHtml.body).toContain('MechForge Desktop');

      // Path traversal attempt should not escape webDistDir
      const escape = await app.inject({ method: 'GET', url: '/..%2F..%2Fpackage.json' });
      expect([403, 200]).toContain(escape.statusCode);
      expect(escape.body).not.toContain('mechforge-monorepo');

      const weaponPng = await app.inject({ method: 'GET', url: '/api/fixtures/weapons_sheet_2x2.png' });
      const weapon = createDefaultAsset('weapon', 'MF_DeskGun', '桌面端导出步枪');
      weapon.shaderType = 'Cutout';
      const project = { ...createDefaultProject(), assets: [weapon] };
      const slot = getTextureSlots(weapon, 'studio')[0]!;

      const res = await app.inject({
        method: 'POST',
        url: '/api/export-local',
        payload: {
          project,
          targetDir: customTarget,
          textures: [{ relativePath: slot.relativeOutputPath, base64Png: weaponPng.rawPayload.toString('base64'), width: 512, height: 512 }],
        },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().folderPath.startsWith(customTarget)).toBe(true);
    } finally {
      await app.close();
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
