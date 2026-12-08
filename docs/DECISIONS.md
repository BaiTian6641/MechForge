# 架构决策记录（Architecture Decision Records）

> 本文档锁定 MechForge v2.0 的关键技术与产品决策。所有决策均经明确确认，若未来需要推翻或调整，须新增一条 `Superseded by ADR-XXX` 记录，禁止静默偏离。

---

### ADR-001：定位升级为通用 RimWorld 美术转模工坊
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：v0.1 仅支持针对 DMS2 机械体的 XML 数值与单图替换，无法满足通用美术资源转 Mod 需求。
- **决策**：v2.0 定位为**通用 RimWorld 美术转模工坊**，原生支持武器、服装/装备、建筑/炮塔、机械体、动物及通用物品等多品类。

---

### ADR-002：严格仅面向 RimWorld 1.7
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：RimWorld 1.7 迁移至 Waylith 引擎（.NET 10 / Vulkan），此前版本存在破坏性 Mod 接口变更。
- **决策**：仅面向 **RimWorld 1.7**，不维护 1.4/1.5/1.6 历史兼容分支；导出固定声明 `<supportedVersions><li>1.7</li></supportedVersions>` 与 `<v1.7>` 加载目录。

---

### ADR-003：独立于 DMS2 / FFF，零强制第三方前置依赖
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：v0.1 强绑定 `Aoba.DeadManSwitch.Core` 与 `AOBA.Framework`，导致离了 DMS2 无法运行且每个导出 Mod 都被迫依赖它们。
- **决策**：核心内核完全独立于 DMS2/FFF，所有基础品类基于原版 RimWorld 1.7 Core（机械体仅按需声明原版 `Ludeon.RimWorld.Biotech` 依赖）。未来如需支持 DMS2 或其他大型框架，一律通过可选的外部 `CatalogSnapshot` 插件机制扩展。

---

### ADR-004：采用 Node.js + TypeScript Monorepo + Web 工作室（后期打包桌面 App）
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：v0.1 采用 C#/WPF（`net10.0-windows`），无法在 macOS 上运行或调试，也难以做复杂的 Canvas/WebGL 图像切图与着色器实时预览。
- **决策**：转向 TypeScript Monorepo（`rimworld-core` + `art-pipeline` + `apps/web` + `apps/server`），开发期直接通过本地 Web 服务并在 Antigravity 内置浏览器实测，Phase 6 再封装跨平台桌面安装包（macOS / Windows）。

---

### ADR-005：无本机游戏依赖的离线优先（Offline-First）架构
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：当前 macOS 开发环境未安装 RimWorld，也无可用 Wine/CrossOver 环境。
- **决策**：内核内置 RimWorld 1.7 原版核心 Schema 与标准 Def 字典，实现**零本机游戏安装即可完整建工程、切图、预览、校验、导出 Mod**；同时预留离线 `CatalogSnapshot v1` 导入接口供后续对接真实游戏目录。

---

### ADR-006：多形态美术导入 + 非破坏性编辑器内分割与槽位重映射
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：上游美术资源以多视图 PNG 为主，同时存在散图、图集、带底色原画等多种形态。
- **决策**：原始素材只读保留在工程 `sources/` 池中，所有切图（网格 / Alpha 自动连通域 / 自由框选）、槽位重映射与图像规范化（裁边/对齐/镜像/Mask）均以非破坏性参数记录，实时驱动预览与导出。

---

### ADR-007：默认采用“轻量继承原版抽象父级”策略
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：v0.1 把 Core 的 `BasePawn`/`BaseMechanoid` 复制为私有基类，导致第三方补丁（如 Combat Extended）无法作用于导出 Mod。
- **决策**：v2.0 默认直接继承 RimWorld 1.7 原版抽象父级（如 `BaseHumanMakeableGun`、`ApparelMakeableBase`、`BuildingBase`、`BaseMechanoid`、`AnimalThingBase`），仅在当前 Def 中输出差异与自定义配置；高级 XML 编辑器仍保留完全自定义能力。

---

### ADR-008：工程存档与玩家 Mod 导出包严格分离
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：v0.1 把含 Base64 贴图的源工程与本机绝对路径清单直接打进了最终 Mod ZIP，导致体积翻倍、隐私泄露且中文文件名在 macOS 乱码。
- **决策**：工程归档（`.rwforge.zip`）与玩家安装版 Mod（纯净目录 / UTF-8 ZIP）彻底分离；玩家版 Mod 严禁包含源工程、原始未切图底稿、本机路径、`.DS_Store` 或 `._*` 文件。

---

### ADR-009：采用 Electron + 进程内 Fastify/`sharp` 封装跨平台桌面端
- **日期**：2026-12-08
- **状态**：已确认（Accepted）
- **背景**：Phase 6 需将 Web + Node.js 工作台封装为 macOS `.dmg` 与 Windows `.exe` 桌面应用，且需要无损高性能 PNG 处理（`sharp`）与原生目录选择/系统文件管理器打开能力。
- **决策**：采用 **Electron 35 + `electron-builder` 26**（`contextIsolation: true` + `sandbox: true`），在主进程内通过 `esbuild` 打包内嵌 Fastify + `@mechforge/rimworld-core` 服务（动态 `127.0.0.1:0` 空闲端口）并仅将原生 `sharp` / `@img/*` 保留在 `app.asar.unpacked`，实现 Web 与桌面端 100% 共享同一套 UI、校验与导出管线，且移除外部 Google Fonts 依赖确保真正 100% 离线瞬启。

