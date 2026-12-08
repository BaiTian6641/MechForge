export interface MechForgeDesktopBridge {
  isDesktop: true;
  platform: string;
  appVersion: string;
  pickExportDirectory: () => Promise<string | null>;
  revealInFolder: (targetPath: string) => Promise<boolean>;
}

declare global {
  interface Window {
    mechforgeDesktop?: MechForgeDesktopBridge;
  }
}
