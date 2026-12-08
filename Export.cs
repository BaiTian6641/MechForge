using System.IO;
using System.IO.Compression;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using System.Windows.Media.Imaging;

namespace MechForge;
public record Finding(string Level, string Message)
{
    public override string ToString() => $"[{Level}] {Message}";
}
public static class Exporter
{
    public static List<Finding> Validate(ForgeProject project, Catalog cat)
    {
        foreach (var u in project.Units) u.Flush();
        var findings = new List<Finding>();
        void Error(string s) => findings.Add(new("错误", s));
        if (!Regex.IsMatch(project.PackageId, @"^[a-zA-Z0-9]+(\.[a-zA-Z0-9_]+)+$")) Error("PackageId 需类似 local.mechforge.custom。");
        if (project.Units.Count == 0) Error("工程至少需要一个机械体。");
        var docs = project.Units.SelectMany(u => u.Docs).Select(d => d.Xml).ToList();
        var keys = new HashSet<string>();
        var named = new HashSet<string>(cat.Named.Keys);
        var known = cat.Definitions.Where(d => d.Id != "").Select(d => Catalog.Key(d.Type, d.Id)).ToHashSet();
        foreach (var x in docs)
        {
            if (x.Attribute("Name") is { } n) { var key = Catalog.Key(x.Name.LocalName, n.Value); if (!keys.Add("abstract:" + key)) Error("重复抽象定义 " + key); named.Add(key); }
            if (x.Element("defName") is { } id)
            {
                var key = Catalog.Key(x.Name.LocalName, id.Value);
                if (!Regex.IsMatch(id.Value, @"^[A-Za-z][A-Za-z0-9_]*$")) Error("无效 defName " + id.Value);
                if (x.Name == "ThingDef" && char.IsDigit(id.Value.LastOrDefault())) Error("ThingDef 名称不能以数字结尾: " + id.Value);
                if (!keys.Add(key)) Error("重复定义 " + key);
                if (known.Contains(key)) Error("与已有定义重名 " + key);
                known.Add(key);
            }
        }
        var classes = ClassNames(cat);
        foreach (var x in docs)
        {
            if (x.Attribute("ParentName") is { } parent && !named.Contains(Catalog.Key(x.Name.LocalName, parent.Value))) Error("缺失父级 " + parent.Value);
            var seenParents = new HashSet<string>(); var cursor = x;
            while (cursor.Attribute("ParentName") is { } p)
            {
                var key = Catalog.Key(cursor.Name.LocalName, p.Value);
                if (!seenParents.Add(key)) { Error("继承循环 " + key); break; }
                var next = docs.FirstOrDefault(d => d.Name == cursor.Name && d.Attribute("Name")?.Value == p.Value) ?? (cat.Named.TryGetValue(key, out var inherited) ? inherited.Xml : null);
                if (next == null) break; cursor = next;
            }
            foreach (var attr in x.DescendantsAndSelf().Attributes("Class"))
                if (!classes.Contains(attr.Value)) Error("程序集未找到 Class: " + attr.Value);
            foreach (var field in x.Descendants().Where(n => !n.HasElements && new[] { "thingClass", "workerClass", "verbClass", "compClass", "graphicClass" }.Contains(n.Name.LocalName)))
                if (field.Value != "" && !classes.Contains(field.Value)) Error("程序集未找到类型: " + field.Value);
            foreach (var node in x.Descendants().Where(n => !n.HasElements))
            {
                var required = node.AncestorsAndSelf().Select(n => n.Attribute("MayRequire")?.Value ?? n.Attribute("MayRequireAnyOf")?.Value).Where(v => v != null).ToArray();
                // Conditional third-party content is left to the game's mod gating, never rewritten.
                if (required.Any(v => v!.Split(',').Any(s => !new[] { "ludeon.rimworld.biotech", "aoba.framework", "aoba.deadmanswitch.core" }.Contains(s.Trim().ToLowerInvariant())))) continue;
                var type = node.Name.LocalName switch
                {
                    "body" => "BodyDef", "race" when x.Name == "PawnKindDef" => "ThingDef", "defaultWeapon" => "ThingDef",
                    "researchPrerequisite" => "ResearchProjectDef", "thinkTreeMain" or "thinkTreeConstant" => "ThinkTreeDef",
                    "defaultFactionType" => "FactionDef", "shaderType" => "ShaderTypeDef", "damageDef" => "DamageDef", "renderTree" => "PawnRenderTreeDef", _ => null
                };
                if (type != null && node.Value != "" && !known.Contains(Catalog.Key(type, node.Value))) Error($"{x.Element("defName")?.Value ?? x.Attribute("Name")?.Value}: 未找到 {type} / {node.Value}");
            }
        }
        foreach (var unit in project.Units)
        {
            if (unit.Race.Element("defName")?.Value != unit.Id || unit.Kind.Element("defName")?.Value != unit.Id || unit.Kind.Element("race")?.Value != unit.Id) Error(unit.Id + ": 机械体与 PawnKind ID 不一致，请通过新建机械体设置 ID。");
            foreach (var path in new[] { "statBases/MoveSpeed", "race/baseHealthScale", "race/baseBodySize" })
                if (unit.Value(unit.Race, path) is { Length: > 0 } text && (!double.TryParse(text, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var val) || !double.IsFinite(val) || val <= 0)) Error(unit.Id + ": " + path + " 必须为正数。");
            if (unit.Recipe is { } recipe && recipe.Element("products")?.Element(unit.Id) == null) Error(unit.Id + ": 孕育配方产品引用失配。");
            if (unit.Recipe == null) findings.Add(new("提示", unit.Id + " 模板没有孕育配方，可用开发者模式生成；若需生产，请添加配方与对应平台定义。"));
            foreach (var tex in unit.Kind.Descendants("texPath"))
            {
                var custom = project.Assets.Select(a => a.Path).ToHashSet(StringComparer.OrdinalIgnoreCase);
                if (custom.Contains(tex.Value + "_south.png") || custom.Contains(tex.Value + ".png"))
                {
                    if (tex.Parent?.Element("graphicClass")?.Value == "Graphic_Multi")
                        foreach (var direction in new[] { "south", "east", "north" }) if (!custom.Contains(tex.Value + "_" + direction + ".png")) Error("自定义 Graphic_Multi 缺少贴图: " + tex.Value + "_" + direction + ".png");
                }
                else if (cat.Texture(tex.Value, "south") == null) findings.Add(new("警告", "无法预览贴图 " + tex.Value + "；可能由资源包或运行时提供。"));
            }
        }
        foreach (var asset in project.Assets)
        {
            if (Path.IsPathRooted(asset.Path) || asset.Path.Contains('\\') || asset.Path.Split('/').Any(p => p is ".." or "." or "") || !asset.Path.EndsWith(".png", StringComparison.OrdinalIgnoreCase)) { Error("非法贴图路径 " + asset.Path); continue; }
            try
            {
                var bytes = asset.Bytes();
                if (bytes.Length > 20_000_000 || bytes.Length < 24 || !bytes.Take(8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })) Error("贴图不是有效 PNG 或超过 20 MB: " + asset.Path);
                else { using var stream = new MemoryStream(bytes); var decoder = new PngBitmapDecoder(stream, BitmapCreateOptions.PreservePixelFormat, BitmapCacheOption.OnLoad); if (decoder.Frames.Count == 0) Error("PNG 没有图像帧: " + asset.Path); }
            }
            catch (Exception ex) when (ex is FormatException or IOException or NotSupportedException or System.Runtime.InteropServices.COMException) { Error("贴图数据损坏 " + asset.Path); }
        }
        if (project.Assets.Select(x => x.Path.ToLowerInvariant()).Distinct().Count() != project.Assets.Count) Error("贴图文件路径重复。");
        findings.Add(new("说明", "此处为静态检查：不等同于游戏加载、技能行为、战斗或存档测试。自定义 C# 行为仍须编写和编译程序集。"));
        return findings.Distinct().ToList();
    }
    static HashSet<string>? cachedClasses;
    static string? cachedRoot;
    public static HashSet<string> ClassNames(Catalog cat)
    {
        if (cachedRoot == cat.Game + cat.Dms + cat.Framework && cachedClasses != null) return cachedClasses;
        var classes = new HashSet<string>(StringComparer.Ordinal);
        var files = Directory.GetFiles(cat.Game, "*.dll").Concat(new[] { cat.Dms, cat.Framework }.SelectMany(x => Directory.GetFiles(x, "*.dll", SearchOption.AllDirectories)));
        foreach (var file in files)
        {
            try
            {
                using var stream = File.OpenRead(file); using var pe = new PEReader(stream);
                if (!pe.HasMetadata) continue;
                var reader = pe.GetMetadataReader();
                foreach (var handle in reader.TypeDefinitions)
                {
                    var type = reader.GetTypeDefinition(handle); var name = reader.GetString(type.Name); var ns = reader.GetString(type.Namespace);
                    classes.Add(name); classes.Add(ns == "" ? name : ns + "." + name);
                }
            }
            catch (BadImageFormatException) { }
        }
        cachedRoot = cat.Game + cat.Dms + cat.Framework; return cachedClasses = classes;
    }
    public static string Export(ForgeProject project, Catalog cat, string parent)
    {
        var findings = Validate(project, cat);
        if (findings.Any(f => f.Level == "错误")) throw new InvalidOperationException(string.Join("\n", findings.Where(f => f.Level == "错误")));
        Directory.CreateDirectory(parent);
        var folder = Path.Combine(Path.GetFullPath(parent), project.PackageId + "_" + DateTime.Now.ToString("yyyyMMdd_HHmmss_fff"));
        if (Directory.Exists(folder)) throw new IOException("导出目录已存在。");
        Directory.CreateDirectory(Path.Combine(folder, "About"));
        Directory.CreateDirectory(Path.Combine(folder, "1.7", "Defs"));
        var dependencies = new List<(string, string, string)> { ("ludeon.rimworld.biotech", "Biotech", ""), ("brrainz.harmony", "Harmony", "2009463077"), ("AOBA.Framework", "Fortified Features Framework", "3498575851"), ("Aoba.DeadManSwitch.Core", "The Dead Man's Switch (DMS2)", "3819799478") };
        foreach (var mod in project.Units.SelectMany(u => u.Docs).Select(d => d.SourceMod).Where(m => m.Length > 0 && !m.Equals("Ludeon.RimWorld", StringComparison.OrdinalIgnoreCase)).Distinct(StringComparer.OrdinalIgnoreCase))
            if (!dependencies.Any(d => d.Item1.Equals(mod, StringComparison.OrdinalIgnoreCase))) dependencies.Add((mod, mod, ""));
        var metadata = new XElement("ModMetaData", new XElement("name", project.Name), new XElement("author", project.Author), new XElement("packageId", project.PackageId),
            new XElement("supportedVersions", new XElement("li", "1.7")),
            new XElement("modDependencies", dependencies.Select(d => new XElement("li", new XElement("packageId", d.Item1), new XElement("displayName", d.Item2), d.Item3 != "" ? new XElement("steamWorkshopUrl", "https://steamcommunity.com/sharedfiles/filedetails/?id=" + d.Item3) : null))),
            new XElement("loadAfter", dependencies.Select(d => new XElement("li", d.Item1))),
            new XElement("description", "Created with MechForge. Requires the original DMS2 and Fortified Features Framework. Contains custom XML definitions and user-imported textures; original assemblies and textures are not bundled."));
        WriteXml(Path.Combine(folder, "About", "About.xml"), metadata);
        WriteXml(Path.Combine(folder, "LoadFolders.xml"), new XElement("loadFolders", new XElement("v1.7", new XElement("li", "/"), new XElement("li", "1.7"))));
        foreach (var unit in project.Units) WriteXml(Path.Combine(folder, "1.7", "Defs", unit.Id + ".xml"), new XElement("Defs", unit.Docs.Select(d => new XElement(d.Xml))));
        foreach (var asset in project.Assets)
        {
            var file = Path.Combine(folder, "1.7", "Textures", asset.Path.Replace('/', Path.DirectorySeparatorChar));
            Directory.CreateDirectory(Path.GetDirectoryName(file)!); File.WriteAllBytes(file, asset.Bytes());
        }
        project.Save(Path.Combine(folder, "MechForge.project.json"));
        File.WriteAllText(Path.Combine(folder, "VALIDATION.txt"), $"Game: {cat.Version}\nDMS: {cat.Dms}\nStatic validation only; in-game verification required.\n" + string.Join("\n", findings));
        File.WriteAllText(Path.Combine(folder, "SOURCE-MANIFEST.json"), JsonSerializer.Serialize(project.Units.SelectMany(x => x.Docs).Select(x => new { role = x.Role, source = x.SourceFile, mod = x.SourceMod }).Distinct(), ForgeProject.Json));
        File.WriteAllText(Path.Combine(folder, "安装说明.txt"), "将本目录完整复制到 RimWorld/Mods 下，然后在游戏模组列表启用。\n加载顺序：Core → Biotech → Harmony → Fortified Features Framework → DMS2 → 本 Mod。\n按各依赖自身的排序规则安排 Harmony / DLC；本 Mod 必须位于 DMS2 之后。\n不能同时启用旧 DMS 与 DMS2，它们共用包 ID。\n孕育配方沿用原模板的研究与孕育舱限制；无配方模板需开发者模式生成。\n导出为新的机械体，不替换原版 DMS 机械体。改动后需重启游戏。\n贴图预览不是游戏渲染，动态炮塔、着色器、动画应在游戏中确认。\n");
        ZipFile.CreateFromDirectory(folder, folder + ".zip");
        return folder;
    }
    public static void WriteXml(string path, XElement root) => new XDocument(new XDeclaration("1.0", "utf-8", null), root).Save(path);
}

public static class SelfTest
{
    public static int Run(string[] args)
    {
        var output = args.SkipWhile(x => x != "--output").Skip(1).FirstOrDefault() ?? Path.Combine(AppContext.BaseDirectory, "test-results");
        Directory.CreateDirectory(output);
        var results = new List<object>();
        var cat = new Catalog();
        var project = new ForgeProject { GamePath = cat.Game, DmsPath = cat.Dms, FrameworkPath = cat.Framework };
        var originalHashes = Directory.GetFiles(cat.Dms, "*.xml", SearchOption.AllDirectories).ToDictionary(f => f, f => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(f))));
        int i = 0;
        foreach (var template in cat.Templates)
        {
            var unit = MechUnit.Create(cat, template, "MFTest_" + ++i + "_Unit");
            project.Units.Add(unit);
        }
        var findings = Exporter.Validate(project, cat);
        results.Add(new { test = "all_templates", count = project.Units.Count, errors = findings.Where(f => f.Level == "错误").ToArray() });
        project.Name = "MechForge 全模板验证"; project.PackageId = "local.mechforge.alltemplates";
        var allFolder = Exporter.Export(project, cat, output);
        results.Add(new { test = "all_template_export", folder = allFolder });
        var sample = new ForgeProject { Name = "MechForge 测试机械体", PackageId = "local.mechforge.sample", GamePath = cat.Game, DmsPath = cat.Dms, FrameworkPath = cat.Framework };
        var selected = cat.Templates.First(t => t.Race.Id == "DMS_Mech_Hyrax");
        var mech = MechUnit.Create(cat, selected, "MF_CustomHyrax");
        mech.Set(mech.Race, "label", "自定义蹄兔"); mech.Set(mech.Kind, "label", "自定义蹄兔");
        mech.Set(mech.Race, "statBases/MoveSpeed", "5.25");
        sample.Units.Add(mech);
        var samplePath = Path.Combine(output, "sample.mechforge.json"); sample.Save(samplePath);
        sample = ForgeProject.Load(samplePath);
        results.Add(new { test = "roundtrip", pass = sample.Units[0].Value(sample.Units[0].Race, "statBases/MoveSpeed") == "5.25" });
        var beast = project.Units.First(u => u.SourceRace == "DMS_AMO_Beast");
        results.Add(new { test = "typed_render_tree_reference_preserved", pass = beast.Value(beast.Race, "race/renderTree") == "DMS_AMO_Beast" });
        bool rejectedDigits = false;
        try { _ = MechUnit.Create(cat, selected, "Invalid123"); } catch (InvalidOperationException) { rejectedDigits = true; }
        results.Add(new { test = "numeric_thing_id_rejected", pass = rejectedDigits });
        var folder = Exporter.Export(sample, cat, output);
        results.Add(new { test = "export", folder, xmlCount = Directory.GetFiles(folder, "*.xml", SearchOption.AllDirectories).Length });
        var before = sample.Units[0].Kind.Element("race")!.Value;
        sample.Units[0].Kind.SetElementValue("race", "MissingRace");
        results.Add(new { test = "invalid_reference_rejected", pass = Exporter.Validate(sample, cat).Any(f => f.Level == "错误" && f.Message.Contains("MissingRace")) });
        sample.Units[0].Kind.SetElementValue("race", before);
        sample.Assets.Add(new TextureAsset { Path = "../escape.png", Base64 = "" });
        results.Add(new { test = "path_traversal_rejected", pass = Exporter.Validate(sample, cat).Any(f => f.Level == "错误" && f.Message.Contains("非法贴图路径")) });
        results.Add(new { test = "source_unchanged", pass = originalHashes.All(x => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(x.Key))) == x.Value) });
        File.WriteAllText(Path.Combine(output, "results.json"), JsonSerializer.Serialize(new { game = cat.Version, templates = cat.Templates.Count, warnings = cat.Warnings, results, findings }, ForgeProject.Json));
        var report = string.Join("\n", cat.Definitions.Where(d => d.Mod.Equals("Aoba.DeadManSwitch.Core", StringComparison.OrdinalIgnoreCase)).GroupBy(d => d.Type).OrderBy(g => g.Key).Select(g => $"{g.Key}: {g.Count()}"));
        File.WriteAllText(Path.Combine(output, "DMS-content-inventory.txt"), report);
        return findings.Any(f => f.Level == "错误") || File.ReadAllText(Path.Combine(output, "results.json")).Contains("\"pass\": false") ? 1 : 0;
    }
}
