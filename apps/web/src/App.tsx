import { useEffect } from 'react';
import { AssetSidebar } from './components/AssetSidebar';
import { ExportStage } from './components/ExportStage';
import { MaskWorkshop } from './components/MaskWorkshop';
import { ParametersStage } from './components/ParametersStage';
import { PreviewDock } from './components/PreviewDock';
import { SlicerStage } from './components/SlicerStage';
import { TopBar } from './components/TopBar';
import { XmlStage } from './components/XmlStage';
import { useStudioStore } from './store/studioStore';

export function App() {
  const activeTab = useStudioStore((s) => s.activeTab);
  const statusMessage = useStudioStore((s) => s.statusMessage);
  const serverOnline = useStudioStore((s) => s.serverOnline);
  const checkServerHealth = useStudioStore((s) => s.checkServerHealth);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);

  useEffect(() => {
    void checkServerHealth();
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        undo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkServerHealth, undo, redo]);

  return (
    <div className="app-shell">
      <TopBar />

      <div className="workspace-grid">
        <AssetSidebar />

        <main className="stage-main">
          {activeTab === 'slicer' && <SlicerStage />}
          {activeTab === 'mask' && <MaskWorkshop />}
          {activeTab === 'params' && <ParametersStage />}
          {activeTab === 'xml' && <XmlStage />}
          {activeTab === 'export' && <ExportStage />}
        </main>

        <PreviewDock />
      </div>

      <footer className="status-bar">
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {statusMessage}
        </span>
        <span style={{ flexShrink: 0, marginLeft: 12 }}>
          <span
            className="status-dot"
            style={{ background: serverOnline ? 'var(--ok)' : 'var(--text-muted)' }}
          />
          {serverOnline ? '本地 Node + sharp 服务已连接' : '纯浏览器离线模式（支持 ZIP 导出）'}
        </span>
      </footer>
    </div>
  );
}
