# 02 · RimWorld 1.7 Mod 技术规范与品类蓝图

> 本文档为 `packages/rimworld-core` 的单一事实来源（Single Source of Truth）。所有 XML 生成器、贴图命名规则、静态校验器与预览着色器必须严格对齐本文档。

---

## 1. RimWorld 1.7 引擎变更与兼容边界

根据 RimWorld 1.7 官方更新说明及本地 1.7.5028 运行日志验证：

| 维度 | 1.7 关键事实 | 对 MechForge 的直接要求 |
| --- | --- | --- |
| 底层引擎与运行时 | 彻底告别 Unity / Mono，全面迁移至基于 BRUTAL 框架的自研 **Waylith 引擎** + **.NET 10** + **Vulkan** | 纯内容/美术 Mod 不生成 Unity AssetBundle；若未来涉及可选 C# 代码生成，必须面向 `.NET 10` |
| 版本声明 | `About.xml` 需明确包含 `<li>1.7</li>`，否则游戏将标黄提示不兼容 | `<supportedVersions>` 固定输出 `<li>1.7</li>` |
| 目录加载 | `LoadFolders.xml` 路径解析更严格，使用 `<v1.7>` 节点；**macOS 隐藏文件 `._*` 与 `.DS_Store` 可能干扰加载** | 导出目录与 ZIP 必须强制过滤 `.DS_Store`、`._*`、`Thumbs.db`；统一使用正斜杠 `/` 与 UTF-8 文件名 |
| 着色器体系 | 原版着色器迁入 `ShaderDefs`（`Shaders.Map.xml` / `Shaders.World.xml`），旧 Unity 自定义着色器失效 | 默认仅使用官方安全 `ShaderTypeDef`：`Cutout`、`CutoutComplex`、`Transparent`、`MetaOverlay` |
| 贴图格式 | 1.6/1.7 原生支持 `.png` 与合规 `.dds`（旧版 RimPy 生成的 DDS 会紫块报错） | **首版默认输出标准 32-bit RGBA `.png`**（无损、100% 安全），后续可选增加合规 BC7 DDS 导出器 |
| XML 与 Def 诊断 | 1.7 启动校验日志更严格；`ThingDef` 的 `defName` **严禁以数字结尾**；1.6+ 起动物 `<wildness>` 从 `<race>` 迁至 `<statBases><Wildness>`；`BaseMechanoid` 需显式补齐 `intelligence`/`thinkTreeMain` | 校验器强制拦截末尾数字与 V09 废弃字段；生成器严格输出 1.7 规范节点 |

---

## 2. 标准 Mod 目录与清单规范

MechForge 导出的每一个 1.7 Mod 必须遵循纯净、可即插即用的标准结构：

```text
<ModFolderName>/
├── About/
│   ├── About.xml                  # ModMetaData（必填）
│   └── Preview.png                # 推荐 640×360 PNG 封面图（可选但强推）
├── LoadFolders.xml                # 显式声明 v1.7 加载路径
└── 1.7/
    ├── Defs/
    │   ├── Weapons/               # 按品类分文件输出，清晰易读
    │   ├── Apparel/
    │   ├── Buildings/
    │   ├── Mechanoids/
    │   ├── Animals/
    │   └── Items/
    └── Textures/
        └── <ModPrefix>/           # 避免与原版或其他 Mod 路径冲突
            └── <Category>/
                └── <AssetId>/
                    └── ...png
```

### `About.xml` 标准模板

```xml
<?xml version="1.0" encoding="utf-8"?>
<ModMetaData>
  <name>My Custom RimWorld Mod</name>
  <author>AuthorName</author>
  <packageId>author.mymod</packageId>
  <modVersion>1.0.0</modVersion>
  <supportedVersions>
    <li>1.7</li>
  </supportedVersions>
  <description>Mod description here.</description>
  <!-- 仅当工程实际使用了需要 DLC 的品类（如机械体需要 Biotech）时才按需写入 modDependencies 与 loadAfter -->
  <modDependencies>
    <!-- 可选：仅当含原版机械体时自动添加 Ludeon.RimWorld.Biotech -->
  </modDependencies>
  <loadAfter>
    <li>Ludeon.RimWorld</li>
  </loadAfter>
</ModMetaData>
```

> **重要改进（相比 v0.1）**：
> - `packageId` 遵循小写点分格式 `^[a-zA-Z0-9]+(\.[a-zA-Z0-9_]+)+$`。
> - **默认不写入任何 DMS2 / FFF / Harmony 依赖**；仅按实际资产用到的依赖自动计算 `modDependencies` 与 `loadAfter`（例如使用了机械体品类 → 自动添加 `Ludeon.RimWorld.Biotech`）。
> - 严禁将 `project.rwforge.json` 或本机绝对路径清单混入玩家版 Mod 根目录。

### `LoadFolders.xml` 标准模板

```xml
<?xml version="1.0" encoding="utf-8"?>
<loadFolders>
  <v1.7>
    <li>/</li>
    <li>1.7</li>
  </v1.7>
</loadFolders>
```

---

## 3. 贴图命名、图形类（GraphicClass）与着色器规范

### 3.1 常见 `graphicClass` 与文件命名契约

| `graphicClass` | 适用场景 | 必需贴图后缀（基于 `texPath`） | 说明 |
| --- | --- | --- | --- |
| `Graphic_Single` | 武器、掉落物/图标、非旋转建筑、单向装饰 | `<texPath>.png` | 武器装备时引擎会自动旋转/水平翻转 |
| `Graphic_Multi` | 机械体、动物、可旋转建筑、穿着服装 | `<texPath>_south.png`、`_east.png`、`_north.png`（`_west.png` 可选） | 缺 `_west.png` 时 RimWorld 自动水平镜像 `_east.png` |
| `Graphic_StackCount` | 可堆叠原料、资源、消耗品 | `<texPath>/<name>_a.png`、`_b.png`、`_c.png`（`texPath` 指向目录） | 按堆叠数量自动切换外观 |
| `Graphic_Random` | 随机外观变体（石块、装饰、多变体物品） | `<texPath>/variant1.png`, `variant2.png` ...（`texPath` 指向目录） | 从目录中随机选取 |
| `Graphic_Linked` | 墙体、栅栏、电网、管道 | 单张 4×4（16 邻接状态）图集 `.png` | 需配合 `<linkType>` 与 `<linkFlags>` |

### 3.2 `CutoutComplex` 双色遮罩（Mask）规则

当 `<shaderType>CutoutComplex</shaderType>`（或服装启用 `<useWornGraphicMask>true</useWornGraphicMask>`）时，RimWorld 按以下规则寻找遮罩图并染色：

- **遮罩文件命名**：
  - `Graphic_Single`：`<texPath>_m.png`
  - `Graphic_Multi`：`<texPath>_southm.png`、`<texPath>_eastm.png`、`<texPath>_northm.png`（及可选 `_westm.png`）
  - 注意：`m` 紧跟方向名之后，**没有额外下划线**（是 `_southm.png`，不是 `_south_m.png`）。
- **RGB 通道染色语义**：
  - **纯黑 `(0, 0, 0)`**：保留底图原始颜色，不染色。
  - **红通道 `R`（`#FF0000`）**：受主色 `<color>`（或材质 Stuff 颜色）乘法染色。
  - **绿通道 `G`（`#00FF00`）**：受副色 `<colorTwo>` 乘法染色。
  - **Alpha 通道**：决定透明裁切边界（通常与底图 Alpha 一致）。
- **像素尺寸建议**：推荐正方形且为 2 的幂次（物品/武器 `128×128` 或 `256×256`；机械体/动物/穿着服装 `256×256` 或 `512×512`；大型多格建筑按格数比例匹配，如 `2×1` 对应 `512×256`），主色底图需要被染色的区域应以**中高明度灰度**绘制，否则乘法染色会发黑。

### 3.3 `drawData` 偏移与比例控制

RimWorld 1.5+ / 1.7 统一推荐使用 `<drawData>` 定义分方向偏移、缩放与层偏移：

```xml
<drawData>
  <defaultData>
    <layer>50</layer>
  </defaultData>
  <dataNorth><offset>(0, 0, 0.1)</offset></dataNorth>
  <dataSouth><offset>(0, 0, 0)</offset></dataSouth>
  <dataEast><offset>(0.1, 0, 0.05)</offset></dataEast>
  <dataWest><offset>(-0.1, 0, 0.05)</offset></dataWest>
</drawData>
```

---

## 4. 六大核心品类 XML 蓝图与贴图槽位矩阵

> 所有品类默认采用 **轻量继承原版核心抽象基类**（如 `BaseHumanMakeableGun`、`ApparelMakeableBase`、`BuildingBase`），确保自动兼容原版平衡与第三方 `PatchOperation`；同时允许用户切换高级 XML 自由定制。

### 4.1 武器（Weapons）
- **子类型**：远程枪械（`BaseHumanMakeableGun` + 弹丸 `BaseBullet`）、近战锐器（`BaseMeleeWeapon_Sharp_Quality`）、近战钝器（`BaseMeleeWeapon_Blunt_Quality`）。
- **核心贴图槽位**：
  - `weapon.main`（必填，`Graphic_Single`）
  - `weapon.mask`（可选，开启 `CutoutComplex` 时为 `_m.png`）
  - `projectile.main`（远程武器可选自定义弹丸贴图，`Graphic_Single`）
- **关键参数**：`equippedAngleOffset`（手持角度，画布可实时旋转调节）、`drawSize`、`statBases`（伤害/精度/冷却/市场价/质量）、`verbs`（射程/连发/预热/弹丸引用）、`tools`（近战挥击部位与伤害）、`costList` / `costStuffCount`、`recipeMaker`（工作台与前置研究）。

### 4.2 服装与装备（Apparel & Equipment）
- **子类型**：躯干服装/护甲（`ApparelMakeableBase` / `ArmorMachineableBase`）、头盔/帽饰（`HatMakeableBase`）、背包/腰带功能装备（`ApparelNoQualityBase` + `renderUtilityAsPack`）。
- **核心贴图槽位**：
  - `item.ground`（必填，地上掉落与图标，`Graphic_Single`，可选 `_m.png`）
  - `worn`（穿着贴图，取决于子类型）：
    - **头饰/背包**：`<wornGraphicPath>_{south|east|north}[_west].png`（+ 可选 `southm/eastm/northm`）
    - **躯干服装/护甲（BodyType 矩阵）**：`<wornGraphicPath>_{Male|Female|Thin|Hulk|Fat}_{south|east|north}[_west].png`（支持用户在编辑器里按需启用体型，或一键将某体型复用/缩放映射到其他体型！）
- **关键参数**：`apparel/layers`（`OnSkin`/`Middle`/`Shell`/`Overhead`/`Belt`）、`apparel/bodyPartGroups`、`useWornGraphicMask`、`wornGraphicData`（四向偏移与缩放）、防寒/防暑、三防护甲、`stuffCategories`、`tags`。

### 4.3 建筑、家具与炮塔（Buildings）
- **子类型**：普通建筑/家具（`BuildingBase` / `FurnitureBase`）、生产工作台（`BuildingProductionBase`）、连体墙/栅栏（`Graphic_Linked`）、防御炮塔（`BuildingTurretBase` + 独立炮管武器 `ThingDef`）。
- **核心贴图槽位**：
  - `building.base`：`Graphic_Single` / `Graphic_Multi`（`_south/_east/_north/_west`）或 `Graphic_Linked` 4×4 图集（+ 可选 `_m` 遮罩）
  - `turret.top`（炮塔专用，炮管旋转层 `Graphic_Single` + `turretTopDrawSize` + `turretTopOffset`）
  - `uiIcon`（可选独立建造菜单图标 `uiIconPath`）
- **关键参数**：`size`（如 `(2,1)` 占地格数）、`rotatable`、`altitudeLayer`、`passability`、`fillPercent`、`designationCategory`、`statBases`（耐久/美观/工作量）、`costList` / `stuffCategories`、`comps`（供电 `CompProperties_Power`、燃料、开关、发光等）。

### 4.4 机械体（Mechanoids — 原版 Biotech，零 DMS2 依赖）
- **核心 Def 组合**：`ThingDef`（继承 `BaseMechanoid` / `BaseMechanoidWalker`）+ `PawnKindDef`（继承 `BaseMechanoidKind`）+ 可选 `RecipeDef`（继承 `BaseMechanoidRecipe` 孕育配方）。
- **核心贴图槽位**：
  - 按 `lifeStages`（可支持 1 个或多个生命阶段）分配：`body.{south|east|north|west}`（`Graphic_Multi`）+ 可选 `body.{south|east|north|west}m`（`CutoutComplex` 遮罩）。
  - 可选附加武器/渲染节点贴图（借助 1.5+/1.7 原版 `PawnRenderTreeDef` / `renderNodeProperties` 或标准 `<weaponTags>`）。
- **关键参数**：移动速度、三防护甲、体型/血量倍率、带宽 `BandwidthCost`、耗电、废料包、`mechWeightClass`（Light/Medium/Heavy/Ultraheavy）、`mechEnabledWorkTypes`、`mechFixedSkillLevel`、`combatPower`、孕育循环/工作量/材料/孕育舱（`MechGestator`）。
- **自动依赖**：仅当工程包含机械体时，导出器才在 `About.xml` 中写入 `Ludeon.RimWorld.Biotech` 依赖。

### 4.5 动物（Animals — 原版 Core）
- **核心 Def 组合**：`ThingDef`（继承 `AnimalThingBase`）+ `PawnKindDef`（继承 `AnimalKindBase`）。
- **核心贴图槽位**：
  - 按 3 个典型生命阶段（幼年 / 亚成年 / 成年）配置 `bodyGraphicData`（`Graphic_Multi`：`_south/_east/_north/_west`），可选 `femaleGraphicData`（雌雄异形）与 `dessicatedBodyGraphicData`（干尸图）。
- **关键参数**：`body`（如 `QuadrupedAnimalWithPaws` / `Bird`）、体型与血量、移动速度、食性 `foodType`、野性 `wildness`、群居/掠食属性、产出（皮革/肉量/毛发/奶）、栖息生态群系 `wildBiomes`、近战攻击 `tools`。

### 4.6 物品与资源（Items & Resources）
- **子类型**：可堆叠原料（`ResourceBase` + `Graphic_StackCount`）、独立杂物/艺术品/消耗品（`Graphic_Single` / `Graphic_Random`）。
- **核心贴图槽位**：单图 / 堆叠多档（`_a`, `_b`, `_c`）/ 随机变体组 + 可选 `_m` 遮罩。

---

## 5. 静态校验规则矩阵（`packages/rimworld-core/validator`）

导出前必须全部通过 `ERROR` 级校验，`WARNING` 级明确呈现但不阻塞导出：

| 编号 | 级别 | 校验项 | 修复了 v0.1 的什么问题 |
| --- | --- | --- | --- |
| V01 | ERROR | `PackageId` 合法格式、`supportedVersions` 含 `1.7` | 防止 1.7 标黄或拒载 |
| V02 | ERROR | 所有 `defName` 全局唯一、合法 XML 名称、**`ThingDef` 不以数字结尾** | 保留并扩展至全品类 |
| V03 | ERROR | `Graphic_Multi` 必须齐备 `south`、`east`、`north` 三向（不再只检查是否含 `south`） | **修复 v0.1 漏报 Bug** |
| V04 | ERROR | 启用 `CutoutComplex` 或 `useWornGraphicMask` 时提示/检查对应 `_m` 遮罩是否缺失且与底图同尺寸 | **补全 v0.1 空白** |
| V05 | ERROR | 数值正数与合理区间检查（`MoveSpeed`/`baseBodySize`/`baseHealthScale` > 0，`size` 正整数等） | 前移至实时表单 + 导出双重拦截 |
| V06 | ERROR | 所有输出路径防越界（无 `..`、无绝对路径、无 `._*`/`.DS_Store`）与有效 PNG 头/尺寸检查 | 跨平台无 WPF 依赖校验 |
| V07 | WARNING | 贴图尺寸非正方形或超过 `1024×1024`、同组四向贴图分辨率不一致、未设置 `Preview.png` | 提前暴露美术规范隐患 |
| V08 | WARNING | 服装仅配置了部分 `BodyType`（提示缺失体型将回退或错位） | 面向服装品类的专属提示 |
| V09 | ERROR | 1.7 破坏性变更检测：拦截 `<race><wildness>`、错放在 `<graphicData>` 内的 `<equippedAngleOffset>` 与 `_south_m` 后缀拼错 | 提前拦截高发 RimWorld 1.6+/1.7 红字报错 |
