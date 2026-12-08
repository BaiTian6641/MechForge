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
    } finally {
      await app.close();
      await fs.rm(tmpExports, { recursive: true, force: true });
    }
  });
});
