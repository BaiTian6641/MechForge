import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import type { FastifyInstance } from 'fastify';
import { createServer } from '@mechforge/server';

let mainWindow: BrowserWindow | null = null;
let server: FastifyInstance | null = null;
let serverUrl = '';

async function startEmbeddedServer(): Promise<string> {
  const webDistDir = path.join(__dirname, 'web');
  const fixturesDir = path.join(__dirname, 'fixtures');
  const exportsDir = path.join(app.getPath('documents'), 'MechForge Exports');

  const instance = await createServer({
    webDistDir,
    fixturesDir,
    exportsDir,
    allowCustomExportDir: true,
  });
  server = instance;

  // Bind ephemeral free port on loopback to avoid any port collisions
  const address = await instance.listen({ host: '127.0.0.1', port: 0 });
  return address;
}

const isSmokeTest = process.argv.includes('--smoke-test');

function smokeLog(msg: string): void {
  if (isSmokeTest) {
    process.stderr.write(`[MECHFORGE-DESKTOP-SMOKE] ${msg}\n`);
  }
}

function createMainWindow(): void {
  nativeTheme.themeSource = 'dark';

  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0b1117',
    title: 'MechForge · RimWorld 1.7 美术转模工坊',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!isSmokeTest) mainWindow?.show();
  });

  if (isSmokeTest) {
    const watchdog = setTimeout(() => {
      smokeLog('FAIL timeout waiting for did-finish-load');
      app.exit(1);
    }, 15000);

    mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
      clearTimeout(watchdog);
      smokeLog(`FAIL did-fail-load code=${code} desc=${desc} url=${url}`);
      app.exit(1);
    });

    mainWindow.webContents.once('did-finish-load', async () => {
      clearTimeout(watchdog);
      try {
        const res = await fetch(`${serverUrl}/api/health`);
        const health = (await res.json()) as { status?: string; sharpVersion?: string };
        const fixturesRes = await fetch(`${serverUrl}/api/fixtures`);
        const fixtures = (await fixturesRes.json()) as { fixtures?: unknown[] };
        const probe = (await mainWindow!.webContents.executeJavaScript(
          `({
            isDesktop: Boolean(window.mechforgeDesktop && window.mechforgeDesktop.isDesktop === true),
            title: document.title,
            rootTextLen: (document.getElementById('root')?.innerText || '').trim().length
          })`,
        )) as { isDesktop: boolean; title: string; rootTextLen: number };

        if (
          health.status !== 'ok' ||
          !health.sharpVersion ||
          !probe.isDesktop ||
          !probe.title.includes('MechForge') ||
          probe.rootTextLen < 20
        ) {
          throw new Error(`Invalid smoke result: health=${JSON.stringify(health)} probe=${JSON.stringify(probe)}`);
        }
        smokeLog(
          `PASS url=${serverUrl} sharp=${health.sharpVersion} fixtures=${fixtures.fixtures?.length ?? 0} isDesktop=${probe.isDesktop} uiChars=${probe.rootTextLen}`,
        );
        app.exit(0);
      } catch (err) {
        smokeLog(`FAIL ${err instanceof Error ? err.stack || err.message : String(err)}`);
        app.exit(1);
      }
    });
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  void mainWindow.loadURL(serverUrl);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('mechforge:pick-export-dir', async () => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const res = win
      ? await dialog.showOpenDialog(win, {
          title: '选择 RimWorld 1.7 Mod 导出目录（如 RimWorld/Mods）',
          properties: ['openDirectory', 'createDirectory'],
        })
      : await dialog.showOpenDialog({
          title: '选择 RimWorld 1.7 Mod 导出目录（如 RimWorld/Mods）',
          properties: ['openDirectory', 'createDirectory'],
        });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0] ?? null;
  });

  ipcMain.handle('mechforge:reveal-in-folder', async (_evt, targetPath: string) => {
    if (typeof targetPath !== 'string' || !path.isAbsolute(targetPath)) return false;
    shell.showItemInFolder(targetPath);
    return true;
  });
}

app.whenReady().then(async () => {
  try {
    smokeLog('app ready, registering IPC & starting embedded Fastify server...');
    registerIpcHandlers();
    serverUrl = await startEmbeddedServer();
    smokeLog(`embedded server listening on ${serverUrl}`);
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.stack || err.message : String(err);
    console.error('[MECHFORGE-DESKTOP] Startup error:', msg);
    if (!isSmokeTest) {
      dialog.showErrorBox('MechForge 启动失败', msg);
    }
    app.exit(1);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (server) {
    void server.close();
    server = null;
  }
});
