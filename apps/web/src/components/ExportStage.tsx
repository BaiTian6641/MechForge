import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  FolderOutput,
  Image,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  computeModDependencies,
  getTextureSlots,
  sanitizePathSegment,
  summarizeFindings,
} from '@mechforge/rimworld-core';
import { useStudioStore } from '../store/studioStore';

export function ExportStage() {
  const project = useStudioStore((s) => s.project);
  const sheets = useStudioStore((s) => s.sheets);
  const pixelVersion = useStudioStore((s) => s.pixelVersion);
  const previewCoverDataUrl = useStudioStore((s) => s.previewCoverDataUrl);
  const serverOnline = useStudioStore((s) => s.serverOnline);

  const generateCoverFromAssets = useStudioStore((s) => s.generateCoverFromAssets);
  const uploadCoverBlob = useStudioStore((s) => s.uploadCoverBlob);
  const getValidationFindings = useStudioStore((s) => s.getValidationFindings);
  const downloadZipInBrowser = useStudioStore((s) => s.downloadZipInBrowser);
  const exportViaLocalServer = useStudioStore((s) => s.exportViaLocalServer);
  const selectAsset = useStudioStore((s) => s.selectAsset);
  const setActiveTab = useStudioStore((s) => s.setActiveTab);

  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<string | null>(null);
  const [lastExportedPath, setLastExportedPath] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const desktopBridge = typeof window !== 'undefined' ? window.mechforgeDesktop : undefined;

  const findings = useMemo(
    () => getValidationFindings(true),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, sheets, pixelVersion],
  );
  const summary = useMemo(() => summarizeFindings(findings), [findings]);
  const deps = useMemo(() => computeModDependencies(project), [project]);

  const plannedFiles = useMemo(() => {
    const prefix = project.metadata.packageId.split('.').pop() || 'studio';
    const list = ['About/About.xml', 'LoadFolders.xml'];
    if (previewCoverDataUrl || project.metadata.hasPreviewImage) list.push('About/Preview.png');
    for (const a of project.assets) {
      list.push(`1.7/Defs/${CATEGORY_LABELS[a.category].folder}/${sanitizePathSegment(a.defName)}.xml`);
      for (const sl of getTextureSlots(a, prefix)) {
        if (a.slots[sl.id]) list.push(`1.7/Textures/${sl.relativeOutputPath}`);
      }
    }
    return list;
  }, [project, previewCoverDataUrl]);

  const handleBrowserExport = async () => {
    setExporting(true);
    setExportResult(null);
    try {
      await downloadZipInBrowser();
      setExportResult('浏览器端已生成并下载标准 RimWorld 1.7 UTF-8 Mod ZIP。');
    } catch (err) {
      setExportResult(`导出被拦截：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleServerExport = async (customTargetDir?: string) => {
    setExporting(true);
    setExportResult(null);
    setLastExportedPath(null);
    try {
      const res = await exportViaLocalServer(customTargetDir);
      if (res.ok) {
        setLastExportedPath(res.folderPath ?? null);
        setExportResult(`已通过本地 Node + sharp 落盘导出：\n目录：${res.folderPath}\n压缩包：${res.zipPath}`);
      } else {
        setExportResult(`服务端导出失败：${res.error}`);
      }
    } catch (err) {
      setExportResult(`请求本地服务失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleDesktopPickAndExport = async () => {
    if (!desktopBridge) return;
    const chosen = await desktopBridge.pickExportDirectory();
    if (!chosen) return;
    await handleServerExport(chosen);
  };

  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '18px 22px' }}>
      <div style={{ maxWidth: 920, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Cover Preview.png Studio */}
        <section className="export-cover-grid">
          <div
            style={{
              width: '100%',
              maxWidth: 320,
              aspectRatio: '16 / 9',
              borderRadius: 6,
              overflow: 'hidden',
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-panel)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {previewCoverDataUrl ? (
              <img src={previewCoverDataUrl} alt="Mod 封面 Preview.png" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 16 }}>
                <Image size={28} />
                <div style={{ marginTop: 6, fontSize: 13 }}>未生成 About/Preview.png (640×360)</div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>RimWorld 1.7 纯净 Mod 导出</h2>
            <p className="field-hint" style={{ margin: 0 }}>
              自动按资产计算依赖（当前依赖：
              <strong>{deps.length === 0 ? '仅原版 Core（零外部前置）' : deps.map((d) => d.displayName).join('、')}</strong>
              ）。导出包不含源工程 JSON、本机路径或 macOS 隐藏文件（`.DS_Store` / `._*`）。
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => void generateCoverFromAssets()}>
                <Sparkles size={15} />
                <span>一键合成 640×360 封面图</span>
              </button>
              <button type="button" onClick={() => coverInputRef.current?.click()}>
                <Upload size={15} />
                <span>上传自定义封面 PNG</span>
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadCoverBlob(f);
                  e.target.value = '';
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                disabled={exporting || summary.errors > 0}
                onClick={() => void handleBrowserExport()}
              >
                <Download size={15} />
                <span>下载 1.7 Mod ZIP（浏览器）</span>
              </button>
              {serverOnline && desktopBridge && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={exporting || summary.errors > 0}
                  onClick={() => void handleDesktopPickAndExport()}
                >
                  <FolderOpen size={15} />
                  <span>选择目标目录并导出（如 RimWorld/Mods）</span>
                </button>
              )}
              {serverOnline && (
                <button
                  type="button"
                  disabled={exporting || summary.errors > 0}
                  onClick={() => void handleServerExport()}
                >
                  <FolderOutput size={15} />
                  <span>通过本地 Node + sharp 优化并落盘</span>
                </button>
              )}
            </div>

            {exportResult && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <pre
                  className="mono"
                  style={{
                    margin: 0,
                    padding: '10px 12px',
                    borderRadius: 6,
                    background: 'var(--bg-panel)',
                    border: '1px solid var(--border-strong)',
                    fontSize: 13,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                    wordBreak: 'break-all',
                    maxWidth: '100%',
                  }}
                >
                  {exportResult}
                </pre>
                {desktopBridge && lastExportedPath && (
                  <button
                    type="button"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => void desktopBridge.revealInFolder(lastExportedPath)}
                  >
                    <ExternalLink size={14} />
                    <span>在系统文件夹中打开导出目录</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        <div className="divider" style={{ margin: 0 }} />

        {/* Validation Findings */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>静态体检报告（V01–V08）</h2>
            <span style={{ fontSize: 13, color: summary.errors > 0 ? 'var(--danger)' : 'var(--ok)' }}>
              {summary.errors === 0 ? '全部错误项清零，允许导出' : `存在 ${summary.errors} 项阻塞错误`}
            </span>
          </div>

          {findings.length === 0 ? (
            <div className="finding-row" style={{ borderLeftColor: 'var(--ok)', background: 'var(--ok-soft)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color="var(--ok)" />
                <span>所有 1.7 规范、贴图槽位、遮罩与路径检查均已通过！</span>
              </span>
            </div>
          ) : (
            findings.map((f, i) => (
              <div key={i} className={`finding-row ${f.level}`}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={14} />
                    <strong>[{f.code}]</strong> {f.message}
                  </span>
                  {f.assetId && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '2px 8px' }}
                      onClick={() => {
                        selectAsset(f.assetId!);
                        setActiveTab(f.code === 'V03' || f.code === 'V04' ? 'slicer' : 'params');
                      }}
                    >
                      定位修复
                    </button>
                  )}
                </div>
                {f.suggestion && <span className="field-hint">建议：{f.suggestion}</span>}
              </div>
            ))
          )}
        </section>

        {/* File Tree Preview */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>待导出 Mod 目录结构预览（{plannedFiles.length} 个文件）</h2>
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: 12,
              background: '#080d12',
              borderRadius: 6,
              border: '1px solid var(--border-hairline)',
              fontSize: 13,
              maxHeight: 220,
              overflow: 'auto',
              color: '#b8d4e0',
            }}
          >
            {plannedFiles.join('\n')}
          </pre>
        </section>
      </div>
    </div>
  );
}
