# 01 · 产品愿景与跨平台解耦架构

## 1. 产品重新定位

MechForge v2.0 定位为 **RimWorld 1.7 通用美术转模工坊（RimWorld 1.7 Art-to-Mod Toolkit）**，面向美术创作者、独立 Modder 与素材整合者：

- **支持多品类 Mod 生产**：武器（近战/远程/投射物）、服装与装备（含人体多体型穿着贴图）、建筑/家具/炮塔、机械体（基于原版 Biotech，不依赖 DMS2）、动物、通用物品/材料。
- **以美术资源为核心驱动**：支持多视图 PNG（Turnaround Sheet / Sprite Sheet）与多种常见美术素材形态导入，允许在编辑器内直接完成**区域分割、槽位重映射、尺寸/基线规范化、Mask 遮罩编辑与实时合成预览**。
- **纯离线与跨平台运行**：在**未安装 RimWorld 的 macOS**、Windows 或 Linux 环境下均可完整完成创作、静态校验与 Mod/ZIP 导出；无需本机游戏安装目录，也无需 DMS2 / FFF 前置。

---

## 2. 总体分层架构

为彻底解决 v0.1 中“WPF UI、Windows 路径、DMS2 扫描、校验导出全部耦合在一起”的问题，v2.0 采用 **TypeScript Monorepo 四层解耦架构**：

```text
MechForge/
├── docs/                          # 规范、架构、审计、路线图与 ADR
├── legacy/                        # (Phase 1 归档) 原 C#/WPF v0.1 参考源码
├── packages/
│   ├── rimworld-core/             # 【层 1】纯 TS RimWorld 1.7 领域内核（零 DOM / 零 OS 依赖）
│   │   ├── schemas/               # 6 大品类 Def 模板、字段元数据、枚举与约束
│   │   ├── inheritance/           # 轻量继承 vs 私有克隆策略、XML AST 构造与格式化
│   │   ├── validator/             # 静态校验器（defName、贴图槽位、Mask、引用、数值范围）
│   │   ├── catalog/               # 内置 1.7 原版核心字典 + 可选离线快照加载器
│   │   └── exporter/              # About.xml / LoadFolders.xml / Defs / UTF-8 ZIP 打包抽象
│   └── art-pipeline/              # 【层 2】美术资产处理引擎（浏览器 Canvas + Node 通用算法）
│       ├── ingest/                # 多形态素材解码、文件名自动识别（_south/_Male/_m 等）
│       ├── slicer/                # 网格分割、Alpha 连通域自动切块、自由框选裁剪
│       ├── remap/                 # 切片 → RimWorld 贴图槽位映射模型与依赖追踪
│       ├── transform/             # 去边裁切、补方、居中/脚底基线对齐、镜像翻转、尺寸规范化
│       └── mask/                  # CutoutComplex 遮罩提取、R/G 通道合成与预览着色器算法
├── apps/
│   ├── web/                       # 【层 3】前端工作室 (React + Vite + TypeScript + Canvas/WebGL)
│   │   ├── workspace/             # 工程管理、多资产切换、增量 Undo/Redo
│   │   ├── studio-slicer/         # 互动切图与槽位重映射画布
│   │   ├── studio-preview/        # 1 格参考网、CutoutComplex 染色模拟、多层挂点拖拽
│   │   ├── studio-defs/           # 表单化参数编辑 + 高级 XML 双向编辑器
│   │   └── studio-export/         # 资产总览体检、Preview.png 制作与一键导出
│   ├── server/                    # 【层 4a】本地 Node.js 后端服务 (Fastify/Express + sharp)
│   │   └── ...                    # 本地文件系统读写、大尺寸高清图批处理、目录导出、可选本机游戏扫描
│   └── desktop/                   # 【层 4b】(Phase 6) 桌面打包壳 (Electron / Tauri)
└── fixtures/                      # 合成测试多视图 PNG、基准样本与自动化回归用例
```

### 各层边界硬约束

| 层级 | 允许依赖 | 严禁依赖 |
| --- | --- | --- |
| `packages/rimworld-core` | 纯 TS、轻量 XML 库、JSZip 抽象 | `window`/`document`、Node `fs`（通过接口注入）、任何特定 Mod 硬编码 |
| `packages/art-pipeline` | ImageData / OffscreenCanvas / 纯像素数组算法 | React 组件、具体后端框架 |
| `apps/web` | React、Vite、`rimworld-core`、`art-pipeline` | 直接读操作系统路径（文件能力经 Browser File API 或 `apps/server` RPC） |
| `apps/server` | Node.js LTS、`sharp`、`rimworld-core` | 浏览器 DOM |

---

## 3. 技术栈选型与理由

| 模块 | 选型 | 选型依据 |
| --- | --- | --- |
| 包管理与 Monorepo | `npm workspaces`（Node.js 内置）+ TypeScript (strict) | 零额外全局工具，macOS/Windows 行为一致 |
| 前端框架 | React 19 + Vite + TypeScript | 生态成熟、热更新极快，便于 Antigravity 内置浏览器高频交互测试 |
| 状态管理与撤销栈 | Zustand + **操作命令/结构共享（资产 Blob 与 JSON 状态分离）** | 彻底修复 v0.1 每次改字段都序列化整份 Base64 贴图导致内存爆炸的缺陷 |
| 画布与预览渲染 | HTML5 Canvas 2D + WebGL2（或 Canvas Pixel Shader） | 原生支持像素级 `CutoutComplex` 双色 Mask 模拟、选框切片、拖拽挂点与 1 格网格 |
| 本地后端与图像处理 | Node.js (20/22 LTS) + Fastify + `sharp` | 跨平台零原生编译障碍（预编译二进制）、高质量 PNG 缩放/裁切/合成、纯净 UTF-8 ZIP 输出 |
| XML 解析与序列化 | `fast-xml-parser` / 自定义保序 XML AST 封装 | 保留属性（`ParentName`/`Class`/`MayRequire`/`Inherit`）、注释和标准 2 空格缩进 |
| 测试体系 | Vitest（单元/快照/导出校验）+ Antigravity 内置浏览器 E2E 实测 | 覆盖核心逻辑回归与真实画布/UI 交互验证 |
| 桌面应用封装（后期） | Electron 或 Tauri v2（待 Phase 6 结合 Node `sharp` 依赖评估） | 开发期纯 Web + Node 跑通全部功能，后期无痛套壳打包 macOS `.dmg` 与 Windows `.exe` |

> **关键设计**：`apps/web` 在**无后端纯浏览器模式**下也能运行核心体验（利用 Browser File API + Canvas + JSZip 导出 ZIP），连接 `apps/server` 后则解锁本地工程文件夹同步、直接导出到指定 Mods 目录与 `sharp` 批处理。这保证了开发测试极度轻量，且部署灵活。

---

## 4. 工程文件格式（v2 资产与定义分离设计）

为解决 v0.1 单一 `.mechforge.json` 内嵌全部 Base64 导致体积膨胀、Git 不友好、Undo 内存爆炸的问题，v2.0 定义两形态工程格式：

1. **工作目录形态（本地开发 / Node 后端推荐）**：
   ```text
   MyModProject/
   ├── project.rwforge.json       # 元数据、物品/生物列表、切片映射表、引用关系（纯轻量 JSON）
   ├── sources/                   # 用户原始导入的高清多视图原图（只读保留，支持随时重新切图！）
   ├── processed/                 # 按槽位规范化后的产物缓存（可由 sources + 切片参数无损重建）
   └── defs/                      # 用户覆盖或自定义的高级 XML 片段（可选）
   ```
2. **单文件归档形态（`.rwforge.zip`）**：导出/分享工程时打包上述目录；**导出给玩家的 RimWorld Mod ZIP 严禁夹带工程源码、原图或本机绝对路径**。

### 核心数据模型（非破坏性重映射）

- **SourceSheet（上游源素材）**：记录原图 ID、文件名、宽高、格式与原始像素，永不覆盖破坏。
- **SliceRegion（切片区域）**：记录在某张 `SourceSheet` 上的裁剪框 `(x, y, w, h)`、旋转/翻转、去边/缩放/基线对齐参数。
- **AssetItem（Mod 资产条目）**：对应一个 RimWorld 目标实体（武器 / 服装 / 建筑 / 机械体 / 动物 / 物品），包含：
  - `category`（品类）
  - `defName`、`label`、`description` 及结构化数值字段
  - `textureSlots`（槽位字典：每个槽位指向一个 `SliceRegion` 或独立图片，如 `body.south`、`body.south_m`、`worn.Male.south`、`turret.top`、`uiIcon`）
  - `inheritanceMode`（`vanilla_parent` 默认轻量继承原版抽象父级 | `standalone` 独立完整定义）
  - `xmlOverrides`（面向进阶用户的节点/原文覆盖）

---

## 5. 无本地游戏环境下的开发与验证闭环

由于当前开发机（macOS）未安装 RimWorld：

1. **内置 1.7 原版核心字典（Built-in Vanilla 1.7 Core Registry）**：
   - 将 RimWorld 1.7 官方核心抽象父级（如 `BaseHumanMakeableGun`、`ApparelMakeableBase`、`BuildingBase`、`AnimalThingBase`、`BaseMechanoid` 等）、标准 `BodyDef`、`WorkTypeDef`、`ShaderTypeDef`、`Graphic_*`、`DamageDef`、`StuffCategoryDef`、`ApparelLayerDef`、`BodyPartGroupDef` 内置为结构化 JSON Schema。
2. **可选的外部 Catalog 快照导入**：
   - 预留标准 `CatalogSnapshot v1` JSON 格式：未来用户在任意一台装有 RimWorld 1.7（或任意第三方 Mod）的 Windows/macOS 电脑上运行轻量化扫描脚本，即可导出一份索引 JSON 拖入工坊，立刻解锁该 Mod 的真实 Def 引用补全与模板。
3. **三层自动化验证**：
   - **L1 静态规则验证**：XML 良构性、1.7 `About.xml` & `LoadFolders.xml` 契约、defName 命名法、贴图路径与方向/遮罩/体型完整性、零 macOS 垃圾文件、UTF-8 ZIP 验证。
   - **L2 浏览器交互实测**：通过 Antigravity 内置浏览器加载本地 Web 服务，实测多视图 PNG 导入 → 切图重映射 → Mask 染色预览 → 参数修改 → 校验与下载 ZIP。
   - **L3 实机 RimWorld 1.7 验证（里程碑抽检）**：将导出的纯净 Mod ZIP 发送至装有 RimWorld 1.7 的机器测试 0 `ConfigErrors` 加载与贴图实机渲染。
