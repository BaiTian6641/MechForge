# 04 · v0.1（C# / WPF）历史版本审查归档

> 审查日期：2026-12-08  
> 审查对象：Git 基线提交 `b0cf193`（由 OpenAI GPT 6.1 Sol 实现的 C# / WPF `net10.0-windows` 首版，核心约 1000 行代码）。

---

## 1. 值得继承与参考的优良设计

| 模块 / 原位置 | 优良实践 | 在 v2.0 中的延续方式 |
| --- | --- | --- |
| `Model.cs:245-273` | **保真 XML 继承结构**：未粗暴拍平 XML，保留了 `Inherit="False"`、`MayRequire`、属性和注释 | v2.0 `rimworld-core` 延续保序 XML AST 生成，同时默认采用更优的“轻量继承原版父级” |
| `Model.cs:278-285` | **按 Def 类型区分引用重写**：避免把与 `ThingDef` 同名的 `PawnRenderTreeDef` / `BodyDef` 误改 | 保留类型感知的引用解析与校验器 |
| `Export.cs:36` | **拦截以数字结尾的 `ThingDef` defName**，防路径穿越、非破坏性处理原文件 | 完整纳入 `rimworld-core/validator`（规则 V02 / V06） |
| `GameProbe/Probe.cs` | **隔离式游戏运行时探测思路**：不污染导出 Mod，通过独立探针验证 0 `ConfigErrors` | 作为未来有实机环境时的 L3 回归验证参考保留 |

---

## 2. 内部代码与逻辑缺陷清单（v2.0 必须根治）

| 编号 | 严重度 | 原代码位置 | 缺陷描述 | v2.0 修复方案 |
| --- | --- | --- | --- | --- |
| L01 | 高 | `Model.cs:30,37,45-52,97`; `Export.cs:9,138`; `MainWindow.xaml.cs:384` | 强耦合 Windows 路径、`explorer.exe`、WPF `PngBitmapDecoder` 与 DMS2/FFF 硬编码依赖，在 macOS 或无 DMS2 环境下无法使用 | 彻底解耦为纯 TypeScript 内核 + Node/Web 跨平台实现；独立于 DMS2，内置原版 1.7 字典 |
| L02 | 高 | `Model.cs:250-273`; `MF_CustomHyrax.xml:33-252` | 将 Core `BasePawn` / `BaseMechanoid` 全部克隆成私有抽象副本，导致第三方 Mod（如 CE）针对原版基类的 `PatchOperation` 全部失效 | 默认采用**轻量继承原版抽象父级**模式，仅输出当前资产的差异与专属节点 |
| L03 | 高 | `Export.cs:82-86` | **缺图校验漏报 Bug**：`Graphic_Multi` 仅在已导入 `_south.png` 时才校验是否缺东/北图；若只导了 `_east`/`_north` 而漏 `_south`，会绕过 ERROR 直接允许导出坏 Mod | 校验器按品类和 `graphicClass` 显式核验全部必填槽位（V03） |
| L04 | 高 | `Export.cs:157-158` | **ZIP 中文文件名跨平台乱码**：实测 `MechForge_Scout_Mod.zip` 内 `安装说明.txt` 在 macOS 解压表呈现为 `ի޻.txt` | 导出 ZIP 强制 UTF-8 编码头并剔除 `._*`/`.DS_Store` |
| L05 | 高 | `MainWindow.xaml.cs:49-54` | **Undo 栈内存爆炸**：每次输入失焦把含全部 Base64 PNG 的整份工程 JSON 压入无上限栈 | 工程状态与图像二进制 Blob 彻底解耦，采用结构共享 + 上限撤销栈 |
| L06 | 中 | `Export.cs:154-156` | 玩家版 Mod 导出包内混入含贴图副本的 `MechForge.project.json` 与泄露本机路径 `D:\Game\STEAM\...` 的 `SOURCE-MANIFEST.json` | 工程存档（`.rwforge.zip`）与玩家 Mod 导出包严格分离，导出包零本地路径泄露 |
| L07 | 中 | `MainWindow.xaml.cs:295,318-319` | 删除机械体或从多向切回单图后，旧贴图仍残留在 `project.Assets` 中被一并打包导出（资产泄漏） | 基于 `SourceSheet → SliceRegion → Slot` 引用计数与垃圾回收，仅导出被引用槽位 |
| L08 | 中 | `Model.cs:239-244` | `MechUnit.Set` 直接修改继承链上最近的父级节点（如把 `MoveSpeed` 写进 `Base_0`），导致看主 Def XML 时看不到修改 | 轻量继承模式下全部修改直写当前资产主 Def，所见即所得 |
| L09 | 中 | `MainWindow.xaml.cs:97` | 工作类型保存时遍历整个 `BasicFields.Children.OfType<CheckBox>()`，面板内新增任何布尔开关都会污染 `mechEnabledWorkTypes` | 使用强类型表单状态模型，严禁通过 UI 控件遍历反推业务数据 |
| L10 | 中 | `MainWindow.xaml.cs:105,170,309` | `lifeStages` 仅读取自身子节点未沿继承链回溯；配方材料只增不删；改名时不联动配方名称与描述 | 结构化 Schema 统一管理阶段/配方/材料增删改，支持标题联动 |
| L11 | 低 | `MainWindow.xaml.cs:132`; `Export.cs:62,111` | 表单允许输入负数/0 且报错后不回滚 UI；`MayRequire` 扫描 DLC 集与白名单不一致；DLL 扫描未定位 `Managed/` 且裸类名混存 | 即时表单受控输入校验 + 统一依赖图谱解析 |

---

## 3. UI 视觉与美术工作流缺陷清单（基于 `test-results/editor-*.png` 审查）

1. **核心美术管线缺失**：无多视图切图、无槽位重映射、无 `CutoutComplex` `_m` 遮罩管理与染色模拟、无尺寸/基线/洋葱皮规范化、无炮塔/武器挂点拖拽、无 1 格参考网格、无 `About/Preview.png` 制作。
2. **视觉与换肤割裂**：
   - 窗口右侧与底部露出一圈 L 形纯白残边；
   - 所有 `ComboBox`、全部滚动条、`CheckBox`、`Slider` 仍为 Windows 原生亮白/浅灰样式，在深色主题中极刺眼。
3. **布局溢出与信息截断**：
   - `武器与功能` 页左列组件列表 8/10 名称硬截断无省略号；顶部 4 个按钮跨列骑在分栏缝隙上；
   - 右下角日志框最后一行文字被横向腰斩截断；
   - `基础与工作` 页超宽单列填单字符数字导致首屏看不到“工作”选项；左栏 `Mod 信息` 标题与标签紧贴挤压。
4. **关键状态反馈缺位**：
   - 预览区 `南/东/北/西` 方向按钮无当前选中态高亮；缩放滑块无百分比数值；棋盘格不可切换浅底/游戏草地底；
   - `外观` 页颜色混用 RGB 与 0–1 浮点却无色块与拾色器；导入按钮看不出哪些方向已自定义贴图。
