# MechForge v2.0 · RimWorld 1.7 通用美术转模工坊

跨平台（macOS / Windows / Linux）、离线优先、**零 DMS2 强制依赖**的 RimWorld 1.7 美术资源处理与 Mod 生成工作台。

## 核心能力

- **6 大 RimWorld 1.7 品类**：武器（远程+弹丸/近战）、服装与装备（含 `Male/Female/Thin/Hulk/Fat` 5 体型穿着矩阵）、建筑/家具/连体墙/炮塔、机械体（基于原版 Biotech，零 DMS2 依赖）、动物（多生命阶段）、物品与堆叠资源。
- **多形态美术导入与互动切图重映射**：拖拽导入多视图 PNG / 图集 / 散图，内置 **Alpha 自动轮廓切块、网格切分、自由框选拖拽** 与 **槽位重映射器**，支持一键顺序映射与服装体型复用。
- **图像规范化与 `CutoutComplex` 遮罩工坊**：自动裁透明边、统一分辨率、脚底基线对齐、水平镜像、去纯色背景、画笔/魔棒编辑 R/G 双色 Mask 通道及底图灰度优化。
- **游戏近似实时预览**：1×1 与多格参考网格、`drawSize` 比例尺、暗格/亮格/草地/石板底色切换、南向洋葱皮对比、四向联排视图、实时 `CutoutComplex` 染色模拟，以及**画布直接拖拽调节炮塔 `offset` 与武器 `equippedAngleOffset`**。
- **纯净 1.7 Mod 导出**：自动按需计算依赖（仅原版 Core 或 Biotech）、一键合成 640×360 `About/Preview.png`、V01–V08 静态校验、UTF-8 ZIP 下载与本地 Node + `sharp` 落盘导出。

## 快速启动

```bash
# 1. 安装依赖
npm install

# 2. 启动本地 Node + sharp 后端（端口 4317，可选；不启动也可纯浏览器离线导出 ZIP）
npm run start:server

# 3. 启动 Web 美术工作室（端口 5173）
npm run dev

# 4. 运行类型检查、全量测试与生产构建
npm run typecheck && npm test && npm run build

# 5. 打包跨平台桌面应用（macOS .dmg / Windows .exe）
npm run desktop:dist:mac && npm run desktop:verify:mac
# Windows 机器上执行：
npm run desktop:dist:win

# 6. 从任意 RimWorld 1.7 或第三方 Mod 目录扫描生成离线字典快照
npm run scan-catalog -- /path/to/RimWorld_or_Mod -o catalog.json
```

## 目录与文档

- 完整架构、RimWorld 1.7 规范、美术管线、v0.1 审计与路线图：[`docs/README.md`](./docs/README.md)
- 多视图合成测试素材：[`fixtures/`](./fixtures/)（可通过 `npm run fixtures` 重新生成）
- 原 C#/WPF v0.1 归档参考：[`legacy/`](./legacy/)
