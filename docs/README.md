# MechForge v2.0 文档中心（RimWorld 1.7 通用美术转模工坊）

> **目标**：从“仅支持 Windows + DMS2 的机械体 XML 表单编辑器（v0.1）”演进为**跨平台（macOS / Windows / Linux）、独立于 DMS2、仅面向 RimWorld 1.7、以多形态美术资源分割/重映射与可视化加工为核心的通用 RimWorld Mod 工坊**。

---

## 文档导航

| 文档 | 内容摘要 | 维护原则 |
| --- | --- | --- |
| [01-vision-and-architecture.md](./01-vision-and-architecture.md) | 产品愿景、系统分层解耦、Node.js + Web + 桌面壳技术栈、工程格式与浏览器测试闭环 | 架构变更需同步记录 ADR |
| [02-rimworld-1.7-spec.md](./02-rimworld-1.7-spec.md) | RimWorld 1.7（Waylith / .NET 10 / Vulkan）官方 Mod 规范、贴图/遮罩规则与 6 大品类 XML 蓝图 | 所有导出与校验器以此为单一事实源 |
| [03-art-pipeline-design.md](./03-art-pipeline-design.md) | 多视图 PNG 及多格式导入、编辑器内分割与槽位重映射、规范化处理、Mask 染色与合成预览 | 美术编辑器功能设计的权威规格 |
| [04-legacy-audit.md](./04-legacy-audit.md) | 原 C#/WPF v0.1（GPT 6.1 Sol 实现）完整代码与 UI 视觉审查归档、可复用经验与缺陷避坑表 | 只增不删，作为重构回归检查依据 |
| [05-roadmap.md](./05-roadmap.md) | Phase 0 ~ Phase 6 里程碑规划、验收标准、内置浏览器 E2E 检查点与风险登记表 | 每完成一个里程碑必须勾选更新 |
| [DECISIONS.md](./DECISIONS.md) | 架构决策记录（ADR-001 ~ ADR-008），锁定核心边界防止中途跑偏 | 任何推翻既有约束的改动必须新增 ADR |

---

## 当前项目状态看板

- **当前阶段**：`Phase 0 ~ Phase 6 全部研发与 macOS 桌面打包已完工`（待在装有 RimWorld 1.7 的机器上做实机抽检与 Windows 打包）
- **已完成阶段**：
  - `Phase 0`（规范调研与文档体系）
  - `Phase 1`（Monorepo + `@mechforge/rimworld-core` 6 品类 1.7 内核 + V01–V09 校验 + `.rwforge.zip` 工程归档）
  - `Phase 2`（`@mechforge/art-pipeline` 切图重映射与 Mask 算法 + 5 套多视图测试夹具）
  - `Phase 3 & Phase 4`（`apps/web` 全 6 品类工作室、互动切图重映射、实时染色、5 体型/多阶段预览与可拖拽挂点，内置浏览器 E2E 压测通过）
  - `Phase 5`（`apps/server` Fastify + `sharp` 本地后端、Mask 遮罩工坊、640×360 封面合成、离线目录扫描 CLI）
  - `Phase 6`（`apps/desktop` Electron 跨平台桌面壳、定制 1024×1024 图标、macOS arm64 `.app`/`.dmg` 真包构建与内嵌服务 E2E 验收通过）
- **Git 追踪状态**：
  - 主分支：`main`
  - 远程仓库：`https://github.com/BaiTian6641/MechForge.git`（本地追踪，按需由用户决定推送时机）
  - 历史基线：`b0cf193` 保存了完整的原 C#/WPF v0.1 文件，重构前暂不删除以便随时对照。

---

## 防偏航（Anti-Drift）协作守则

为了防止多轮迭代或切换会话后偏离核心目标，所有后续开发必须遵循以下 5 条铁律：

1. **严守 1.7 唯一版本边界**：不引入 1.4/1.5/1.6 兼容分支与历史包袱，全部 XML、目录结构与校验规则仅对标 RimWorld 1.7。
2. **严守“零 DMS2 强制依赖”原则**：任何基础品类（武器、服装、建筑、动物、原版 Biotech 机械体、物品）的创建与导出，都不得强绑定 DMS2 或 FFF；第三方 Mod 仅作为未来的可选扩展 Catalog。
3. **美术加工优先于手写 XML**：每个核心品类的开发顺序固定为 `美术导入/切图重映射 → 规范化与染色/挂点预览 → 精简参数表单 → XML 生成与静态校验`，严禁退化成纯 XML 树编辑器。
4. **文档先行、Git 原子提交**：每次启动新里程碑前先核对 [05-roadmap.md](./05-roadmap.md) 与 [DECISIONS.md](./DECISIONS.md)；每个功能子阶段完成后必须更新路线图勾选状态并提交清晰的 Git commit。
5. **浏览器实测闭环**：前端任何阶段交付必须启动本地服务，并在 Antigravity 内置浏览器完成端到端交互验证（上传/切图/重映射/预览/校验/导出 ZIP 检查），杜绝“只编译不跑界面”。
