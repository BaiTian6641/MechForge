import { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import {
  generateAboutXml,
  generateAssetDefsXml,
  generateLoadFoldersXml,
} from '@mechforge/rimworld-core';
import { useStudioStore } from '../store/studioStore';

type XmlDocKind = 'asset' | 'about' | 'loadFolders';

export function XmlStage() {
  const project = useStudioStore((s) => s.project);
  const selectedAssetId = useStudioStore((s) => s.selectedAssetId);
  const updateAsset = useStudioStore((s) => s.updateAsset);
  const setStatus = useStudioStore((s) => s.setStatus);

  const [docKind, setDocKind] = useState<XmlDocKind>('asset');
  const asset = project.assets.find((a) => a.id === selectedAssetId);

  const generatedXml = useMemo(() => {
    if (docKind === 'about') return generateAboutXml(project);
    if (docKind === 'loadFolders') return generateLoadFoldersXml();
    if (!asset) return '';
    return generateAssetDefsXml({ ...asset, customXmlOverride: undefined }, project);
  }, [docKind, asset, project]);

  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (docKind === 'asset' && asset?.customXmlOverride) {
      setDraft(asset.customXmlOverride);
    } else {
      setDraft(generatedXml);
    }
  }, [docKind, asset?.id, asset?.customXmlOverride, generatedXml]);

  const isOverridden = docKind === 'asset' && Boolean(asset?.customXmlOverride);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: 16, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div className="segmented">
          <button type="button" className={docKind === 'asset' ? 'active' : ''} onClick={() => setDocKind('asset')}>
            当前资产 Def XML ({asset?.defName})
          </button>
          <button type="button" className={docKind === 'about' ? 'active' : ''} onClick={() => setDocKind('about')}>
            About/About.xml
          </button>
          <button
            type="button"
            className={docKind === 'loadFolders' ? 'active' : ''}
            onClick={() => setDocKind('loadFolders')}
          >
            LoadFolders.xml
          </button>
        </div>

        {docKind === 'asset' && asset && (
          <div style={{ display: 'flex', gap: 8 }}>
            {isOverridden && (
              <button
                type="button"
                onClick={() => {
                  updateAsset(asset.id, { customXmlOverride: undefined });
                  setStatus('已恢复由表单自动生成 XML');
                }}
              >
                <RotateCcw size={14} />
                <span>恢复自动生成</span>
              </button>
            )}
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                updateAsset(asset.id, { customXmlOverride: draft });
                setStatus(`已应用 ${asset.defName} 自定义 XML 覆盖（校验器将实时检查语法）`);
              }}
            >
              <Check size={14} />
              <span>应用 XML 覆盖</span>
            </button>
          </div>
        )}
      </div>

      <span className="field-hint">
        {docKind === 'asset'
          ? isOverridden
            ? '当前处于手动 XML 覆盖模式；点击“恢复自动生成”可重新由表单驱动。'
            : '以下为严格按 RimWorld 1.7 原版轻量继承规范实时生成的 XML，可直接修改后点击“应用 XML 覆盖”。'
          : '清单文件由工程元数据与资产依赖自动计算生成（零 DMS2 硬编码依赖）。'}
      </span>

      <textarea
        className="xml-editor"
        value={draft}
        readOnly={docKind !== 'asset'}
        onChange={(e) => setDraft(e.target.value)}
        spellCheck={false}
      />
    </div>
  );
}
