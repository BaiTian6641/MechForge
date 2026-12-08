import { useRef, useState } from 'react';
import { FolderOpen, FolderPlus, Plus, Save, Trash2, Upload } from 'lucide-react';
import { CATEGORY_LABELS, type AssetCategory } from '@mechforge/rimworld-core';
import { useStudioStore } from '../store/studioStore';

const CATEGORIES: AssetCategory[] = ['weapon', 'apparel', 'building', 'mechanoid', 'animal', 'item'];

export function AssetSidebar() {
  const project = useStudioStore((s) => s.project);
  const selectedAssetId = useStudioStore((s) => s.selectedAssetId);
  const selectAsset = useStudioStore((s) => s.selectAsset);
  const addAsset = useStudioStore((s) => s.addAsset);
  const deleteAsset = useStudioStore((s) => s.deleteAsset);
  const updateMetadata = useStudioStore((s) => s.updateMetadata);
  const importCatalogSnapshotJson = useStudioStore((s) => s.importCatalogSnapshotJson);
  const saveProjectArchive = useStudioStore((s) => s.saveProjectArchive);
  const openProjectArchive = useStudioStore((s) => s.openProjectArchive);
  const setStatus = useStudioStore((s) => s.setStatus);

  const [newCategory, setNewCategory] = useState<AssetCategory>('weapon');
  const catalogInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);

  const handleProjectOpen = async (file: File) => {
    try {
      await openProjectArchive(file);
    } catch (err) {
      setStatus(`打开工程失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleCatalogUpload = async (file: File) => {
    try {
      const text = await file.text();
      importCatalogSnapshotJson(text);
    } catch (err) {
      setStatus(`离线字典导入失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <aside className="sidebar">
      <div className="section-header">
        <h2>工程资产</h2>
        <span className="field-hint">{project.assets.length} 项</span>
      </div>

      <div style={{ padding: '10px 10px 4px', display: 'flex', gap: 6 }}>
        <select
          aria-label="选择新建资产品类"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value as AssetCategory)}
          style={{ flex: 1, padding: '6px 26px 6px 8px', fontSize: 13 }}
        >
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORY_LABELS[cat].zh}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-primary"
          onClick={() => addAsset(newCategory)}
          title="新增该品类的 RimWorld 1.7 资产"
        >
          <Plus size={15} />
          <span>新增</span>
        </button>
      </div>

      <div className="asset-list">
        {project.assets.map((asset) => {
          const active = asset.id === selectedAssetId;
          const boundCount = Object.keys(asset.slots).length;
          return (
            <div key={asset.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className={`asset-row ${active ? 'active' : ''}`}
                onClick={() => selectAsset(asset.id)}
                style={{ flex: 1, minWidth: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
              >
                <span className="asset-row-title">{asset.label || asset.defName}</span>
                <span className="asset-row-meta">
                  {CATEGORY_LABELS[asset.category].zh} · {asset.defName} · {boundCount} 贴图
                </span>
              </button>
              {project.assets.length > 1 && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: 6 }}
                  title={`删除 ${asset.defName}`}
                  onClick={() => deleteAsset(asset.id)}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ borderTop: '1px solid var(--border-hairline)', padding: '12px 12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <button
            type="button"
            onClick={() => void saveProjectArchive()}
            title="保存完整工程归档 (.rwforge.zip)，包含原图、切片、槽位与手绘 Mask"
          >
            <Save size={14} />
            <span>保存工程</span>
          </button>
          <button
            type="button"
            onClick={() => projectInputRef.current?.click()}
            title="打开之前保存的 .rwforge.zip 工程归档"
          >
            <FolderOpen size={14} />
            <span>打开工程</span>
          </button>
          <input
            ref={projectInputRef}
            type="file"
            accept=".zip,.rwforge.zip,application/zip"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleProjectOpen(f);
              e.target.value = '';
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ fontSize: 14 }}>Mod 元数据 (1.7)</strong>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '4px 6px', fontSize: 13 }}
            title="导入从其他机器导出的 CatalogSnapshot JSON 离线字典"
            onClick={() => catalogInputRef.current?.click()}
          >
            <Upload size={13} />
            <span>字典</span>
          </button>
          <input
            ref={catalogInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleCatalogUpload(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="mod-name">Mod 名称</label>
          <input
            id="mod-name"
            type="text"
            value={project.metadata.name}
            onChange={(e) => updateMetadata({ name: e.target.value })}
          />
        </div>

        <div className="field">
          <label htmlFor="mod-pkg">Package ID</label>
          <input
            id="mod-pkg"
            type="text"
            className="mono"
            value={project.metadata.packageId}
            onChange={(e) => updateMetadata({ packageId: e.target.value })}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 82px', gap: 8 }}>
          <div className="field">
            <label htmlFor="mod-author">作者</label>
            <input
              id="mod-author"
              type="text"
              value={project.metadata.author}
              onChange={(e) => updateMetadata({ author: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="mod-ver">版本</label>
            <input
              id="mod-ver"
              type="text"
              className="mono"
              value={project.metadata.modVersion}
              onChange={(e) => updateMetadata({ modVersion: e.target.value })}
            />
          </div>
        </div>

        {project.catalogSnapshots.length > 0 && (
          <div className="field-hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <FolderPlus size={14} />
            <span>已挂载 {project.catalogSnapshots.length} 个离线扩展字典</span>
          </div>
        )}
      </div>
    </aside>
  );
}
