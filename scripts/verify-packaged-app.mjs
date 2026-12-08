import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const REPO_ROOT = process.cwd();
const APP_BIN = path.join(
  REPO_ROOT,
  'release/mac-arm64/MechForge Studio.app/Contents/MacOS/MechForge Studio',
);
const ASAR_MAIN = path.join(
  REPO_ROOT,
  'release/mac-arm64/MechForge Studio.app/Contents/Resources/app.asar/dist/main.cjs',
);
const DMG_PATH = path.join(REPO_ROOT, 'release/MechForge Studio-2.0.0-alpha.1-arm64.dmg');

async function verify() {
  const dmgStat = await fs.stat(DMG_PATH);
  if (dmgStat.size < 50_000_000) {
    throw new Error(`Unexpectedly small DMG (${dmgStat.size} bytes)`);
  }

  const tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), 'mechforge-app-verify-'));
  const probeScript = `
    const Module = require('module');
    const fs = require('fs');
    const path = require('path');
    const origLoad = Module._load;
    Module._load = function(req, ...rest) {
      if (req === 'electron') {
        return {
          app: { whenReady: () => Promise.resolve(), getPath: () => ${JSON.stringify(tmpOut)}, on: () => {}, exit: (c) => process.exit(c) },
          BrowserWindow: class {
            constructor() { this.webContents = { setWindowOpenHandler: () => {}, on: () => {}, once: () => {} }; }
            once() {}
            on() {}
            loadURL(url) {
              (async () => {
                const health = await (await fetch(url + '/api/health')).json();
                const fixtures = await (await fetch(url + '/api/fixtures')).json();
                const html = await (await fetch(url + '/')).text();
                const pngBuf = Buffer.from(await (await fetch(url + '/api/fixtures/weapons_sheet_2x2.png')).arrayBuffer());
                const expRes = await fetch(url + '/api/export-local', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    targetDir: ${JSON.stringify(tmpOut)},
                    project: {
                      formatVersion: 2,
                      targetRimWorldVersion: '1.7',
                      metadata: { name: 'App Verify Mod', author: 'Verifier', packageId: 'verify.desktop.app', modVersion: '1.0.0', description: 'Smoke', hasPreviewImage: true },
                      assets: [{
                        id: 'w1', category: 'weapon', defName: 'MF_AppVerifyGun', label: '桌面打包测试枪', description: 'ok',
                        graphicClass: 'Graphic_Single', shaderType: 'Cutout', color: [255,255,255], colorTwo: [255,255,255],
                        slots: { 'weapon.main': { slotId: 'weapon.main', sourceSheetId: 's', sliceId: 'sl', width: 512, height: 512 } },
                        config: {
                          subtype: 'ranged', parentName: 'BaseHumanMakeableGun', equippedAngleOffset: 0, drawSize: 1, mass: 3, workToMake: 10000,
                          costList: [{ thingDef: 'Steel', count: 50 }], stuffCategories: [], weaponTags: ['IndustrialGunAdvanced'],
                          ranged: { range: 28, warmupTime: 1, cooldownTime: 1.5, burstShotCount: 3, ticksBetweenBurstShots: 8, accuracyTouch: 0.6, accuracyShort: 0.7, accuracyMedium: 0.6, accuracyLong: 0.5, damageDef: 'Bullet', damageAmount: 12, armorPenetration: 0.2, projectileSpeed: 70, soundCast: 'Shot_AssaultRifle', hasCustomProjectileTexture: false },
                          meleeTools: [{ label: 'stock', capacities: ['Blunt'], power: 8, cooldownTime: 2 }]
                        }
                      }],
                      catalogSnapshots: []
                    },
                    textures: [{ relativePath: 'app/Weapons/MF_AppVerifyGun/MF_AppVerifyGun.png', base64Png: pngBuf.toString('base64'), width: 512, height: 512 }],
                    previewBase64Png: pngBuf.toString('base64')
                  })
                });
                const expJson = await expRes.json();
                if (!expJson.ok || !fs.existsSync(expJson.zipPath)) {
                  throw new Error('Packaged export failed: ' + JSON.stringify(expJson));
                }
                console.log(JSON.stringify({ ok: true, sharp: health.sharpVersion, fixtures: fixtures.fixtures.length, htmlOk: html.includes('MechForge'), exportedFiles: expJson.manifest.files.length }));
                process.exit(0);
              })().catch((e) => { console.error(e); process.exit(1); });
            }
          },
          dialog: { showErrorBox: (t, m) => console.error(t, m) },
          ipcMain: { handle: () => {} },
          nativeTheme: {},
          shell: {}
        };
      }
      return origLoad.call(this, req, ...rest);
    };
    require(${JSON.stringify(ASAR_MAIN)});
  `;

  try {
    const { stdout } = await execFileAsync(APP_BIN, ['-e', probeScript], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      timeout: 15000,
    });
    console.log('Packaged macOS .app E2E verification PASSED:', stdout.trim());
    console.log('DMG ready:', DMG_PATH, `(${(dmgStat.size / 1024 / 1024).toFixed(1)} MB)`);
  } finally {
    await fs.rm(tmpOut, { recursive: true, force: true });
  }
}

await verify();
