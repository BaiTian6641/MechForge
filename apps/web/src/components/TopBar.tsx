import {
  CheckCircle2,
  Code2,
  Download,
  ImagePlus,
  Layers,
  Paintbrush,
  Redo2,
  Scissors,
  Sliders,
  Undo2,
} from 'lucide-react';
import { useStudioStore, type StudioTab } from '../store/studioStore';

const TABS: Array<{ id: StudioTab; label: string; icon: typeof Scissors }> = [
  { id: 'slicer', label: '切图与重映射', icon: Scissors },
  { id: 'mask', label: 'Mask 遮罩工坊', icon: Paintbrush },
  { id: 'params', label: '属性与配方', icon: Sliders },
  { id: 'xml', label: 'XML 定义', icon: Code2 },
  { id: 'export', label: '校验与导出', icon: CheckCircle2 },
];

export function TopBar() {
  const activeTab = useStudioStore((s) => s.activeTab);
  const setActiveTab = useStudioStore((s) => s.setActiveTab);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const undoCount = useStudioStore((s) => s.undoStack.length);
  const redoCount = useStudioStore((s) => s.redoStack.length);
  const loadDemoFixtures = useStudioStore((s) => s.loadDemoFixtures);
  const serverOnline = useStudioStore((s) => s.serverOnline);

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-title">MechForge</span>
        <span className="brand-sub">RimWorld 1.7 美术转模工坊</span>
      </div>

      <nav className="topbar-nav" aria-label="工作台视图">
        <div className="segmented">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                className={activeTab === t.id ? 'active' : ''}
                onClick={() => setActiveTab(t.id)}
              >
                <Icon size={15} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="topbar-actions">
        <button
          type="button"
          className="btn-ghost"
          onClick={undo}
          disabled={undoCount === 0}
          title="撤销 (Undo)"
        >
          <Undo2 size={15} />
          <span>撤销</span>
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={redo}
          disabled={redoCount === 0}
          title="重做 (Redo)"
        >
          <Redo2 size={15} />
        </button>
        <button
          type="button"
          onClick={() => void loadDemoFixtures()}
          title="一键导入内置多视图 PNG 示例素材"
        >
          <ImagePlus size={15} />
          <span>载入示例素材</span>
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setActiveTab('export')}
          title={serverOnline ? '本地 Node 服务已连接，支持目录与 ZIP 导出' : '进入校验与导出'}
        >
          <Download size={15} />
          <span>导出 1.7 Mod</span>
        </button>
      </div>
    </header>
  );
}
