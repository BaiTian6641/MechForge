# 05 · 分阶段路线图与防偏航追踪清单

> **核心原则**：小步快跑、每阶段可独立验收、每阶段必须同时通过 **自动化单元测试 + Antigravity 内置浏览器实测 + Git 原子提交**，杜绝范围蔓延或烂尾。

---

## 里程碑总览

| 阶段 | 目标 | 核心产出 | 状态 |
| --- | --- | --- | --- |
| **Phase 0** | 审计基线、1.7 规范调研、Git 与文档体系落盘 | `.gitignore`、Git 基线、`docs/*` 完整规格与 ADR | ✅ 已完成 |
| **Phase 1** | Monorepo 骨架 + `rimworld-core` 领域内核 | `npm workspaces` 工作区、6 品类 1.7 Schema、XML 生成、校验器、UTF-8 ZIP 导出、Vitest 回归 | ✅ 已完成 |
| **Phase 2** | `art-pipeline` 图像与切图重映射核心引擎 | 网格/连通域/自由切图、槽位映射、去底/裁边/基线对齐/镜像、Mask 染色算法 + 合成测试素材 | ✅ 已完成 |
| **Phase 3** | Web 工作室 MVP（切图重映射 + 预览 + 武器/建筑/物品全链路） | React+Vite 深色工业美学 UI、互动切图台、1 格实时染色预览、导出纯净 1.7 Mod ZIP（浏览器端到端实测） | ✅ 已完成 |
| **Phase 4** | 全品类补齐（服装多体型 + 机械体 Biotech + 动物）与多层挂点拖拽 | 服装 5 体型映射与轮廓叠影、机械体多阶段与孕育配方、动物多阶段、炮塔/武器交互拖拽 `offset`/`pivot` | ✅ 已完成 |
| **Phase 5** | Node.js 本地服务（`apps/server`）与进阶生产力 | 目录式工程持久化、`sharp` 高清批处理、Mask 画笔/魔棒、`About/Preview.png` 生成、离线 Catalog 快照导入、高级 XML 双向编辑 | ✅ 已完成 |
| **Phase 6** | 桌面应用打包与跨平台发布验证 | Electron 桌面壳、定制图标、原生目录选择/访达定位、macOS `.app`/`.dmg` 实测通过 + Windows NSIS/Portable 配置就绪 | ✅ 已完成（待实机 RimWorld 1.7 抽检） |

---

## 分阶段详细任务与验收标准（Definition of Done）

### Phase 0：审计、规范与文档落盘 ✅
- [x] 完整审查原 C#/WPF v0.1 源码、示例 Mod、测试日志与 4 张 UI 截图
- [x] 调研 RimWorld 1.7（Waylith / .NET 10 / Vulkan）官方 Mod API 变更与贴图/Mask 规则
- [x] 初始化本地 Git 仓库（`main` 分支，关联远程 `origin`），建立 `.gitignore` 并提交原基线
- [x] 建立 `docs/` 文档中心（架构、1.7 规范、美术管线、历史审计、路线图、ADR）

---

### Phase 1：Monorepo 骨架与 `packages/rimworld-core` 内核 ✅
**任务清单**：
- [x] 将原根目录 C#/WPF 文件整理归档至 `legacy/`（保留完整 git 历史与可查性）
- [x] 初始化 `npm workspaces`、根 `package.json`、`tsconfig.base.json`、Vitest 配置
- [x] 实现 `packages/rimworld-core`：
  - [x] RimWorld 1.7 原版核心字典（抽象父级、常用 `BodyDef`、`WorkTypeDef`、`ShaderTypeDef`、`StuffCategoryDef`、`ApparelLayerDef`、`BodyPartGroupDef`）
  - [x] 6 大品类数据模型与默认模板工厂（武器、服装、建筑、机械体、动物、物品）
  - [x] XML AST 生成与保序格式化器（支持轻量继承原版父级 + 完整节点覆写）
  - [x] 静态校验器（覆盖 [02-rimworld-1.7-spec.md](./02-rimworld-1.7-spec.md) 全部 V01–V08 规则，彻底修复 v0.1 缺图漏报）
  - [x] 纯净 Mod 目录树构建器与 UTF-8 ZIP 打包器（自动按品类计算 `modDependencies`，绝不硬编码 DMS2，过滤 `._*`/`.DS_Store`）
- [x] 编写完备的 Vitest 单元测试（覆盖全部 6 个品类的生成、校验正反例与 ZIP 解包验证）

**验收标准（DoD）**：
- `pnpm test` 全部通过（0 警告、0 跳过）；
- 自动化测试能为 6 大品类生成合法的 RimWorld 1.7 Mod ZIP，解包核验目录、XML 语法、依赖列表与 UTF-8 文件名无误。

---

### Phase 2：美术资源处理引擎 `packages/art-pipeline` ✅
**任务清单**：
- [x] 制作内置多视图合成测试夹具（`fixtures/`：4 向机械体合图、多武器图集、服装多视图、测试 Mask 图）
- [x] 实现多形态素材解码与文件名智能解析器（自动识别 `_south`/`_east`/`_north`/`_west`/`_m`/`_Male`/`_Female`/`_a`/`_b` 等）
- [x] 实现三种切图引擎：
  - [x] 网格切分器（Row × Col + Margin/Padding）
  - [x] Alpha 连通域自动切块器（含噪点面积过滤与部件合并半径）
  - [x] 自由选框与槽位重映射数据模型（含西向自动镜像标记与非破坏性重算）
- [x] 实现图像规范化管线：
  - [x] 纯色背景清理（容差 + 边缘去杂色）
  - [x] 自动裁边、留白控制、统一画布尺寸（128/256/512/1024 及建筑 `W×H` 比例画布）
  - [x] 几何中心 / 脚底基线对齐、水平/垂直翻转、自由旋转
- [x] 实现 `CutoutComplex` 双色 Mask 像素级染色合成算法（供 Canvas/WebGL 预览与自动化像素断言复用）
- [x] 为切图、对齐、镜像与 Mask 染色编写 Vitest 单元测试

**验收标准（DoD）**：
- 给定 `fixtures/` 中的多视图 PNG，算法能稳定检测 4 个视角包围盒、归一化为同基线 `256×256` RGBA、自动镜像西向、并准确输出 `CutoutComplex` R/G 通道染色结果。

---

### Phase 3：Web 工作室 MVP（切图重映射 + 实时预览 + 首批品类闭环） ✅
**任务清单**：
- [x] 搭建 `apps/web`（React + Vite + TypeScript），设计统一的高对比度深色工坊 UI（彻底消除原生亮白控件割裂与文字截断）
- [x] 实现工程工作台：Mod 元数据管理、资产列表、命令式 Undo/Redo（资产与状态分离）
- [x] 实现 **互动切图与重映射工作台（Studio Slicer）**：
  - [x] 拖拽上传多视图 PNG / 散图；原图画布缩放平移
  - [x] 一键切换网格切分 / 自动连通域切分 / 手动画框微调
  - [x] 切片拖拽映射至目标贴图槽位卡片，清晰展示“已映射 / 自动镜像 / 缺失”状态
  - [x] 批量规范化参数面板（分辨率、裁边、脚底基线、洋葱皮叠影开关）
- [x] 实现 **实时游戏近似预览视口（Preview Viewport）**：
  - [x] 背景切换（暗棋盘 / 亮棋盘 / RimWorld 草地石板底）
  - [x] 1×1（及建筑 `W×H`）参考网格 + `drawSize` 真实比例缩放
  - [x] 实时 `CutoutComplex` 主色/副色拾色器染色模拟 + 四向切换（带明确高亮）与四向联排模式
- [x] 优先打通 **武器、建筑、通用物品** 三大品类的表单配置 + 静态校验面板 + 浏览器一键导出 1.7 Mod ZIP

**浏览器 E2E 验收标准（Antigravity 内置浏览器实测）**：
- [x] 已在 `1440×900`、`1036×900` 与 `390×844` 视口完成全链路实测（0 JS 错误、0 网络错误、0 校验报错，实测导出纯净 RimWorld 1.7 Mod 目录与 ZIP）。

---

### Phase 4：全品类补齐（服装 + 原版机械体 + 动物）与多层交互挂点 ✅
**任务清单**：
- [x] **服装与装备品类**：支持地上图 + 5 种人体体型（`Male`/`Female`/`Thin`/`Hulk`/`Fat`）矩阵槽位，支持“单体型一键复用/微调缩放至全体型”，预览画布叠加标准体型半透明轮廓
- [x] **机械体品类（原版 Biotech，独立于 DMS2）**：支持多生命阶段、带宽/护甲/工作类型配置、原版孕育配方（材料增删改联动），导出自动注入 `Ludeon.RimWorld.Biotech` 依赖
- [x] **动物品类（原版 Core）**：支持幼年/亚成年/成年多阶段贴图、雌雄异形可选槽位、生态群系与产出配置
- [x] **多层合成与画布拖拽挂点**：
  - [x] 炮塔/武装机械体：本体 + 炮塔/武器叠层预览，鼠标直接拖拽调节各方向 `offset` 并同步回写配置
  - [x] 武器：人形剪影叠影 + 拖拽调节 `equippedAngleOffset`

---

### Phase 5：本地 Node.js 服务（`apps/server`）与进阶生产力 ✅
**任务清单**：
- [x] 搭建 `apps/server`（Fastify + `sharp`）：支持读写本地目录式工程（`project.rwforge.json` + `sources/`）、高清图无损批处理导出、直接导出至目录与 UTF-8 ZIP
- [x] 实现 **Mask 遮罩交互编辑工具**：魔棒选区 + 简易画笔（红=主色、绿=副色、黑=保留原色）+ 一键底图去饱和灰度优化
- [x] 实现 **`About/Preview.png`（640×360）封面生成器**：支持直接导入或从工程精选资产一键拼版合成
- [x] 实现 **高级 XML 覆盖编辑器**：支持查看实时生成的 1.7 Def / `About.xml` / `LoadFolders.xml` 并编辑覆盖，配合静态校验器实时检错
- [x] 实现 **离线 Catalog 快照导入机制**：支持导入 `CatalogSnapshot v1` JSON 并合并进内置 1.7 字典

---

### Phase 6：跨平台桌面应用打包与发布 ✅
**任务清单**：
- [x] 选用 Electron 35 + `electron-builder` 26（ADR-009），进程内集成 `apps/web` 静态包与 `apps/server`（Fastify + `sharp`）
- [x] 实现桌面原生能力桥接：系统目录选择器（直接选择 `RimWorld/Mods` 导出）+ 系统文件管理器定位打开 + 移除外部字体实现 100% 离线瞬启
- [x] 生成定制 1024×1024 桌面图标并成功打出 macOS arm64 `.app` 与 `.dmg`（`release/`），通过 `npm run desktop:verify:mac` 真包端到端验证（`sharp` 压缩 + 自定义目录导出 1.7 Mod ZIP）
- [x] 配置 Windows x64（NSIS 安装器 + Portable 便携版）`electron-builder.yml` 与 `npm run desktop:dist:win` 构建命令
- [ ] （后续实机环节）在装有 RimWorld 1.7 的机器上对全部 6 大品类导出 Mod 进行 0 `ConfigErrors` 实机冒烟测试

---

## 风险登记与缓解措施

| 风险 | 影响 | 缓解策略 |
| --- | --- | --- |
| 开发机无 RimWorld 1.7，无法每步实机启动游戏 | 可能出现冷门 XML 标签拼写或层级偏差 | 以 [02-rimworld-1.7-spec.md](./02-rimworld-1.7-spec.md) 与官方/真实 1.7 Def 样本为蓝本构建严格 Schema；在 Phase 1/4/6 预留实机验证包供有游戏环境的机器快速核验 |
| 浏览器端处理超大图集（如 4K×4K 多视图）卡顿 | 切图交互掉帧 | 画布采用缩略图代理 + 离屏渲染；批处理与导出大文件时交由 Web Worker 或 Phase 5 Node `sharp` 服务执行 |
| 品类过多导致表单 UI 膨胀回 v0.1 的杂乱状态 | 破坏美术工作流体验 | 采用“核心必填参数置顶 + 折叠进阶组 + 按需展开高级 XML”的渐进式披露设计，坚持美术工作台为主视觉中心 |
| 第三方 Mod 需求过早渗入核心架构 | 拖慢通用工坊交付 | 通过 `DECISIONS.md` 严格锁定：所有第三方框架（如 DMS2/FFF/CE）统一通过 Phase 5 的 Catalog 快照插件机制接入，不侵入核心代码 |
