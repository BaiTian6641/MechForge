using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;

namespace MechForge;

public record SourceDef(XElement Xml, string File, string Mod, string Root)
{
    public string Id => Xml.Element("defName")?.Value ?? "";
    public string Type => Xml.Name.LocalName;
    public string Label => Xml.Element("label")?.Value ?? Id;
}
public record MechTemplate(SourceDef Race, SourceDef Kind)
{
    public override string ToString() => $"{Kind.Label}   ·   {Kind.Id}";
}
public sealed class Catalog
{
    public string Game { get; }
    public string Dms { get; }
    public string Framework { get; }
    public List<SourceDef> Definitions { get; } = [];
    public List<MechTemplate> Templates { get; } = [];
    public List<string> Warnings { get; } = [];
    public List<string> TextureRoots { get; } = [];
    public Dictionary<string, SourceDef> Named { get; } = new(StringComparer.Ordinal);
    public string Version => File.ReadAllText(Path.Combine(Game, "Version.txt")).Trim();
    static readonly string DefaultGame = @"D:\Game\STEAM\steamapps\common\RimWorld";

    public Catalog(string? game = null, string? dms = null, string? framework = null)
    {
        Game = Path.GetFullPath(game ?? DefaultGame);
        Dms = Path.GetFullPath(dms ?? FindMod(Game, "Aoba.DeadManSwitch.Core", "RW17_3819799478"));
        Framework = Path.GetFullPath(framework ?? FindMod(Game, "AOBA.Framework", null));
        if (!File.Exists(Path.Combine(Game, "Version.txt")) || !Version.StartsWith("1.7."))
            throw new InvalidOperationException("请选择 RimWorld 1.7 游戏目录，当前目录未找到 1.7 Version.txt。");
        foreach (var expansion in new[] { "Core", "Royalty", "Ideology", "Biotech", "Anomaly", "Odyssey" })
            ScanFolder(Path.Combine(Game, "Data", expansion), "Ludeon.RimWorld" + (expansion == "Core" ? "" : "." + expansion));
        ScanMod(Framework, "AOBA.Framework");
        ScanMod(Dms, "Aoba.DeadManSwitch.Core");
        foreach (var def in Definitions.Where(x => x.Xml.Attribute("Name") != null))
            Named[Key(def.Type, def.Xml.Attribute("Name")!.Value)] = def;
        var races = Definitions.Where(x => x.Mod.Equals("Aoba.DeadManSwitch.Core", StringComparison.OrdinalIgnoreCase) && x.Type == "ThingDef" && x.Id != "" && !IsAbstract(x.Xml))
            .Where(x => Chain(x).Any(p => p.Xml.Element("race") != null) && Chain(x).Any(p => p.Xml.Attribute("Name")?.Value == "BaseMechanoid"))
            .ToDictionary(x => x.Id);
        foreach (var kind in Definitions.Where(x => x.Mod.Equals("Aoba.DeadManSwitch.Core", StringComparison.OrdinalIgnoreCase) && x.Type == "PawnKindDef" && x.Id != "" && !IsAbstract(x.Xml)))
        {
            var raceName = Chain(kind).Select(x => x.Xml.Element("race")?.Value).FirstOrDefault(x => x != null);
            if (raceName != null && races.TryGetValue(raceName, out var race)) Templates.Add(new(race, kind));
        }
        Templates.Sort((a, b) => string.Compare(a.Kind.Id, b.Kind.Id, StringComparison.Ordinal));
        if (Templates.Count == 0) throw new InvalidOperationException("所选 DMS 未找到机械体模板，请确认是 DMS 2 的 1.7 版本。");
    }
    public static bool IsAbstract(XElement x) => string.Equals(x.Attribute("Abstract")?.Value, "true", StringComparison.OrdinalIgnoreCase);
    public static string Key(string type, string name) => type + ":" + name;
    public static string FindMod(string game, string id, string? preferred)
    {
        var mods = Path.Combine(game, "Mods");
        if (preferred != null && Directory.Exists(Path.Combine(mods, preferred))) return Path.Combine(mods, preferred);
        var workshop = Path.GetFullPath(Path.Combine(game, "..", "..", "workshop", "content", "294100"));
        foreach (var dir in new[] { mods, workshop }.Where(Directory.Exists).SelectMany(Directory.GetDirectories))
        {
            var about = Path.Combine(dir, "About", "About.xml");
            try { if (File.Exists(about) && Read(about).Root?.Element("packageId")?.Value.Equals(id, StringComparison.OrdinalIgnoreCase) == true) return dir; } catch (XmlException) { }
        }
        throw new DirectoryNotFoundException($"未找到 {id}，请在路径设置中指定目录。");
    }
    public static XDocument Read(string file)
    {
        using var reader = XmlReader.Create(file, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null });
        return XDocument.Load(reader);
    }
    public static XElement Parse(string xml)
    {
        using var reader = XmlReader.Create(new StringReader(xml), new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null });
        return XElement.Load(reader);
    }
    void ScanMod(string root, string id)
    {
        var load = Path.Combine(root, "LoadFolders.xml");
        if (!File.Exists(load)) load = Path.Combine(root, "loadFolders.xml");
        // Resolve version folders in order, later relative Def paths replace earlier ones, just as RimWorld does.
        var folders = File.Exists(load) ? Read(load).Root?.Element("v1.7")?.Elements("li").Where(IsEnabled).Select(x => x.Value.Trim().TrimStart('/', '\\')).ToList() : null;
        folders ??= ["", "1.7"];
        var files = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var folder in folders)
        {
            var path = Path.Combine(root, folder);
            if (Directory.Exists(Path.Combine(path, "Textures"))) TextureRoots.Insert(0, Path.Combine(path, "Textures"));
            var defs = Path.Combine(path, "Defs");
            if (Directory.Exists(defs)) foreach (var file in Directory.GetFiles(defs, "*.xml", SearchOption.AllDirectories)) files[Path.GetRelativePath(defs, file)] = file;
        }
        foreach (var file in files.Values) ScanFile(file, id, root);
    }
    static readonly HashSet<string> Installed = new(new[] { "Ludeon.RimWorld", "Ludeon.RimWorld.Biotech", "AOBA.Framework", "Aoba.DeadManSwitch.Core", "brrainz.harmony" }, StringComparer.OrdinalIgnoreCase);
    public static bool IsEnabled(XElement node)
    {
        bool Any(string? text) => text != null && text.Split(',').Any(x => Installed.Contains(x.Trim()));
        if (node.Attribute("IfModActive") is { } active && !Any(active.Value)) return false;
        if (node.Attribute("IfModNotActive") is { } inactive && Any(inactive.Value)) return false;
        return true;
    }
    void ScanFolder(string root, string id)
    {
        if (Directory.Exists(Path.Combine(root, "Textures"))) TextureRoots.Add(Path.Combine(root, "Textures"));
        var defs = Path.Combine(root, "Defs");
        if (Directory.Exists(defs)) foreach (var file in Directory.GetFiles(defs, "*.xml", SearchOption.AllDirectories)) ScanFile(file, id, root);
    }
    void ScanFile(string file, string id, string root)
    {
        try
        {
            var doc = Read(file);
            if (doc.Root?.Name != "Defs") return;
            Definitions.AddRange(doc.Root.Elements().Select(x => new SourceDef(new XElement(x), file, id, root)));
        }
        catch (XmlException ex) { Warnings.Add(file + ": " + ex.Message); }
    }
    public IEnumerable<SourceDef> Chain(SourceDef def)
    {
        var visited = new HashSet<string>();
        yield return def;
        while (def.Xml.Attribute("ParentName") is { } parent)
        {
            var key = Key(def.Type, parent.Value);
            if (!visited.Add(key)) throw new InvalidOperationException("继承循环: " + key);
            if (!Named.TryGetValue(key, out var next)) { Warnings.Add("未找到继承父级 " + key); yield break; }
            def = next; yield return def;
        }
    }
    public SourceDef? Def(string type, string id) => Definitions.LastOrDefault(x => x.Type == type && x.Id == id);
    public string? Texture(string tex, string direction)
    {
        if (tex.Contains("..") || Path.IsPathRooted(tex)) return null;
        foreach (var root in TextureRoots)
            foreach (var suffix in new[] { "_" + direction + ".png", ".png" })
            {
                var file = Path.Combine(root, tex.Replace('/', Path.DirectorySeparatorChar) + suffix);
                if (File.Exists(file)) return file;
            }
        if (direction == "west") return Texture(tex, "east");
        return null;
    }
}

public sealed class ForgeProject
{
    public int FormatVersion { get; set; } = 1;
    public string Name { get; set; } = "MechForge 自定义机械体";
    public string PackageId { get; set; } = "local.mechforge.custom";
    public string Author { get; set; } = "MechForge";
    public string GamePath { get; set; } = "";
    public string DmsPath { get; set; } = "";
    public string FrameworkPath { get; set; } = "";
    public List<MechUnit> Units { get; set; } = [];
    public List<TextureAsset> Assets { get; set; } = [];
    public static JsonSerializerOptions Json { get; } = new() { WriteIndented = true };
    public void Save(string path)
    {
        foreach (var unit in Units) unit.Flush();
        File.WriteAllText(path, JsonSerializer.Serialize(this, Json));
    }
    public static ForgeProject Load(string path)
    {
        if (new FileInfo(path).Length > 150_000_000) throw new InvalidOperationException("工程超过 150 MB。");
        var project = JsonSerializer.Deserialize<ForgeProject>(File.ReadAllText(path), Json) ?? throw new InvalidOperationException("工程文件为空。");
        if (project.FormatVersion != 1) throw new InvalidOperationException("不支持该工程格式版本。");
        foreach (var d in project.Units.SelectMany(x => x.Docs)) _ = d.Xml;
        return project;
    }
}
public sealed class TextureAsset
{
    public string Path { get; set; } = "";
    public string Base64 { get; set; } = "";
    public byte[] Bytes() => Convert.FromBase64String(Base64);
}
public sealed class EditableDef
{
    public string Role { get; set; } = "";
    public string SourceFile { get; set; } = "";
    public string SourceMod { get; set; } = "";
    public string Content { get; set; } = "";
    [System.Text.Json.Serialization.JsonIgnore] XElement? parsed;
    [System.Text.Json.Serialization.JsonIgnore] public XElement Xml => parsed ??= Catalog.Parse(Content);
    public void Flush() => Content = Xml.ToString();
    public void Replace(XElement xml) { parsed = xml; Flush(); }
    public override string ToString() => Role + "  ·  " + (Xml.Element("defName")?.Value ?? Xml.Attribute("Name")?.Value ?? Xml.Name.LocalName);
}
public sealed class MechUnit
{
    public string Id { get; set; } = "";
    public string SourceRace { get; set; } = "";
    public string SourceKind { get; set; } = "";
    public List<EditableDef> Docs { get; set; } = [];
    [System.Text.Json.Serialization.JsonIgnore] public XElement Race => Docs.First(x => x.Role == "机械体").Xml;
    [System.Text.Json.Serialization.JsonIgnore] public XElement Kind => Docs.First(x => x.Role == "生成与外观").Xml;
    [System.Text.Json.Serialization.JsonIgnore] public XElement? Recipe => Docs.FirstOrDefault(x => x.Role == "孕育配方")?.Xml;
    public override string ToString() => (Race.Element("label")?.Value ?? Id) + "  ·  " + Id;
    public void Flush() { foreach (var d in Docs) d.Flush(); }
    public IEnumerable<XElement> Chain(XElement def)
    {
        var seen = new HashSet<string>();
        yield return def;
        while (def.Attribute("ParentName") is { } parent && seen.Add(parent.Value))
        {
            var next = Docs.Select(x => x.Xml).FirstOrDefault(x => x.Name == def.Name && x.Attribute("Name")?.Value == parent.Value);
            if (next == null) yield break;
            def = next; yield return def;
        }
    }
    public string Value(XElement root, string path)
    {
        foreach (var def in Chain(root)) if (Find(def, path) is { } x) return x.Value;
        return "";
    }
    public IEnumerable<XElement> List(XElement root, string path)
    {
        foreach (var definition in Chain(root))
        {
            var list = Find(definition, path); if (list == null) continue;
            foreach (var item in list.Elements()) yield return item;
            if (list.Attribute("Inherit")?.Value.Equals("false", StringComparison.OrdinalIgnoreCase) == true) yield break;
        }
    }
    public static XElement? Find(XElement root, string path)
    {
        XElement? node = root;
        foreach (var name in path.Split('/')) node = node?.Element(name);
        return node;
    }
    public static XElement Ensure(XElement root, string path)
    {
        foreach (var name in path.Split('/')) { var next = root.Element(name); if (next == null) { next = new XElement(name); root.Add(next); } root = next; }
        return root;
    }
    public void Set(XElement root, string path, string value)
    {
        // Edit the nearest existing node in this unit's private inheritance chain. No flattening or guessed inheritance merge.
        var node = Chain(root).Select(x => Find(x, path)).FirstOrDefault(x => x != null) ?? Ensure(root, path);
        node.Value = value;
    }
    public static MechUnit Create(Catalog cat, MechTemplate template, string id)
    {
        if (!Regex.IsMatch(id, @"^[A-Za-z][A-Za-z0-9_]{1,78}[A-Za-z_]$")) throw new InvalidOperationException("ID 需为 3–80 位英文字母、数字、下划线，以字母开头，且不能以数字结尾（RimWorld ThingDef 限制）。");
        var unit = new MechUnit { Id = id, SourceRace = template.Race.Id, SourceKind = template.Kind.Id };
        var cloned = new Dictionary<string, string>();
        XElement Clone(SourceDef source, string role, bool isParent = false)
        {
            var copy = new XElement(source.Xml);
            if (isParent)
            {
                var oldName = copy.Attribute("Name")!.Value;
                var key = Catalog.Key(source.Type, oldName);
                if (cloned.TryGetValue(key, out var exists)) return unit.Docs.First(x => x.Xml.Attribute("Name")?.Value == exists).Xml;
                var newName = id + "_Base_" + cloned.Count;
                cloned[key] = newName;
                copy.SetAttributeValue("Name", newName);
            }
            else copy.Attribute("Name")?.Remove();
            unit.Docs.Add(new EditableDef { Role = role, SourceFile = source.File, SourceMod = source.Mod, Content = copy.ToString() });
            var edit = unit.Docs[^1];
            if (copy.Attribute("ParentName") is { } parent)
            {
                if (!cat.Named.TryGetValue(Catalog.Key(source.Type, parent.Value), out var parentDef)) throw new InvalidOperationException("父级定义未找到: " + parent.Value);
                var privateParent = Clone(parentDef, "继承 / " + parent.Value, true);
                copy.SetAttributeValue("ParentName", privateParent.Attribute("Name")!.Value);
            }
            edit.Replace(copy);
            return edit.Xml;
        }
        var race = Clone(template.Race, "机械体"); race.SetElementValue("defName", id);
        var kind = Clone(template.Kind, "生成与外观"); kind.SetElementValue("defName", id); kind.SetElementValue("race", id);
        // Private copies preserve all original parent nodes, including list directives and conditional requirements.
        // Retarget only self-references in this unit; arbitrary shared weapons, bodies and abilities remain dependencies.
        foreach (var doc in unit.Docs)
            foreach (var node in doc.Xml.Descendants().Where(x => !x.HasElements))
            {
                // Def names are scoped by Def type. A render tree/body can legitimately share a race's name.
                // Only remap fields whose target type is explicitly the cloned race or PawnKind.
                if (node.Value == template.Race.Id && new[] { "race", "thingDef", "ThingDef" }.Contains(node.Name.LocalName)) node.Value = id;
                if (node.Value == template.Kind.Id && new[] { "kindDef", "pawnKind", "pawnKindDef", "mechKind" }.Contains(node.Name.LocalName)) node.Value = id;
            }
        var recipe = cat.Definitions.FirstOrDefault(x => x.Type == "RecipeDef" && x.Id != "" && x.Xml.Element("products")?.Element(template.Race.Id) != null);
        if (recipe != null)
        {
            var r = Clone(recipe, "孕育配方"); r.SetElementValue("defName", id + "_Gestate");
            foreach (var node in r.Descendants().ToArray())
            {
                if (node.Name == template.Race.Id) node.Name = id;
                if (!node.HasElements && node.Name == "ThingDef" && node.Value == template.Race.Id) node.Value = id;
            }
        }
        unit.Flush(); return unit;
    }
}
