import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('mechforgeDesktop', {
  isDesktop: true,
  platform: process.platform,
  appVersion: '2.0.0-alpha.1',
  pickExportDirectory: (): Promise<string | null> =>
    ipcRenderer.invoke('mechforge:pick-export-dir'),
  revealInFolder: (targetPath: string): Promise<boolean> =>
    ipcRenderer.invoke('mechforge:reveal-in-folder', targetPath),
});
