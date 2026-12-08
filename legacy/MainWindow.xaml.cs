using System.ComponentModel;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Xml.Linq;
using Microsoft.Win32;

namespace MechForge;
public partial class MainWindow : Window
{
    Catalog catalog = null!;
    ForgeProject project = new();
    MechUnit? unit;
    XElement? selected;
    string direction = "south";
    string? projectFile;
    bool refreshing, dirty;
    readonly Stack<string> undo = new();
    string snapshot = "";
    readonly string home = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", ".."));
    public MainWindow()
    {
        InitializeComponent();
        Loaded += (_, _) => Guard(() =>
        {
            var config = Path.Combine(AppContext.BaseDirectory, "paths.json");
            if (File.Exists(config))
            {
                var paths = JsonSerializer.Deserialize<string[]>(File.ReadAllText(config))!;
                catalog = new Catalog(paths[0], paths[1], paths[2]);
            }
            else catalog = new Catalog();
            StartProject();
            Log.Text = $"已扫描 {catalog.Templates.Count} 个机械体模板。\n{catalog.Definitions.Count} 个参考定义。\n\n选择“从 DMS 创建”开始。\n\n所有功能参数可在完整定义中编辑，包括原模板父级。\n\n预览显示原始 PNG，不模拟游戏渲染。";
        });
        Closing += OnClosing;
    }
    void Guard(Action action) { try { action(); } catch (Exception e) { Log.Text = e.Message; MessageBox.Show(this, e.Message, "MechForge", MessageBoxButton.OK, MessageBoxImage.Warning); } }
    void StartProject()
    {
        project = new ForgeProject { GamePath = catalog.Game, DmsPath = catalog.Dms, FrameworkPath = catalog.Framework };
        unit = null; projectFile = null; undo.Clear(); dirty = false;
        RefreshAll(); snapshot = Serialize();
        EnvironmentLabel.Text = $"RimWorld {catalog.Version}   ·   DMS 2 / {catalog.Templates.Count} 个模板   ·   Biotech + FFF";
    }
    string Serialize() { foreach (var u in project.Units) u.Flush(); return JsonSerializer.Serialize(project, ForgeProject.Json); }
    void Changed()
    {
        if (refreshing) return;
        var next = Serialize();
        if (snapshot != next) { undo.Push(snapshot); snapshot = next; dirty = true; Status.Text = "已修改 · 请保存工程；导出后需重启游戏加载"; }
    }
    bool CanLeave()
    {
        KeyboardFocusClear();
        if (!dirty) return true;
        var answer = MessageBox.Show(this, "工程尚未保存。是否保存当前修改？", "MechForge", MessageBoxButton.YesNoCancel);
        if (answer == MessageBoxResult.Cancel) return false;
        return answer != MessageBoxResult.Yes || Save();
    }
    void OnClosing(object? sender, CancelEventArgs e) { if (!CanLeave()) e.Cancel = true; }
    void KeyboardFocusClear() => System.Windows.Input.Keyboard.ClearFocus();
    void RefreshAll()
    {
        refreshing = true;
        ModName.Text = project.Name; ModId.Text = project.PackageId; ModAuthor.Text = project.Author;
        UnitsList.ItemsSource = null; UnitsList.ItemsSource = project.Units;
        UnitsList.SelectedItem = unit ?? project.Units.FirstOrDefault();
        unit = UnitsList.SelectedItem as MechUnit;
        refreshing = false; RefreshUnit();
    }
    void RefreshUnit()
    {
        refreshing = true;
        BasicFields.Children.Clear(); RecipeFields.Children.Clear(); AppearanceFields.Children.Clear();
        ModulesList.ItemsSource = null; DocPicker.ItemsSource = null; XmlTree.Items.Clear(); RawXml.Clear(); selected = null;
        if (unit == null) { StagePicker.ItemsSource = null; TexturePicker.ItemsSource = null; Preview.Source = null; refreshing = false; return; }
        Heading(BasicFields, "身份与参数");
        AddField(BasicFields, "名称", unit.Race, "label");
        AddField(BasicFields, "生成名称", unit.Kind, "label");
        AddField(BasicFields, "描述", unit.Race, "description", multiline: true);
        Heading(BasicFields, "机体与装甲");
        foreach (var (label, path) in new[] { ("移动速度（格/秒）", "statBases/MoveSpeed"), ("锐器护甲（0.5 = 50%）", "statBases/ArmorRating_Sharp"), ("钝器护甲", "statBases/ArmorRating_Blunt"), ("热能护甲", "statBases/ArmorRating_Heat"), ("生命值倍率", "race/baseHealthScale"), ("体型", "race/baseBodySize"), ("带宽", "statBases/BandwidthCost"), ("耗电倍率", "statBases/MechEnergyUsageFactor"), ("充电废料包", "statBases/WastepacksPerRecharge"), ("固定工作技能", "race/mechFixedSkillLevel"), ("全局工作速度", "statBases/WorkSpeedGlobal") }) AddField(BasicFields, label, unit.Race, path, numeric: true);
        AddField(BasicFields, "身体结构 BodyDef", unit.Race, "race/body", suggestions: catalog.Definitions.Where(d => d.Type == "BodyDef").Select(d => d.Id));
        AddField(BasicFields, "战斗点数", unit.Kind, "combatPower", numeric: true);
        Heading(BasicFields, "可执行工作");
        var works = unit.List(unit.Race, "race/mechEnabledWorkTypes").Select(x => x.Value).ToHashSet();
        foreach (var work in catalog.Definitions.Where(d => d.Type == "WorkTypeDef" && d.Id != "").OrderBy(d => d.Id))
        {
            var check = new CheckBox { Content = work.Label + " / " + work.Id, IsChecked = works.Contains(work.Id), Tag = work.Id };
            check.Click += (_, _) =>
            {
                var list = MechUnit.Ensure(unit.Race, "race/mechEnabledWorkTypes"); list.SetAttributeValue("Inherit", "False"); list.RemoveNodes();
                foreach (var c in BasicFields.Children.OfType<CheckBox>().Where(c => c.IsChecked == true)) list.Add(new XElement("li", c.Tag));
                Changed(); RefreshTree();
            };
            BasicFields.Children.Add(check);
        }
        BasicFields.Children.Add(new TextBlock { Text = "工作类型还受机体能力、工作技能与 AI 行为树限制。", Foreground = Brushes.LightSlateGray, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(6, 10, 6, 10) });
        BuildRecipes(); RefreshModules();
        DocPicker.ItemsSource = unit.Docs; DocPicker.SelectedIndex = 0;
        var stages = unit.Kind.Element("lifeStages")?.Elements("li").ToList() ?? [];
        StagePicker.ItemsSource = stages.Select((x, i) => $"阶段 {i + 1} · {x.Element("bodyGraphicData")?.Element("texPath")?.Value}").ToList(); StagePicker.SelectedIndex = stages.Count > 0 ? 0 : -1;
        refreshing = false;
        RefreshAppearance(); RefreshTextures(); RefreshTree();
    }
    void Heading(StackPanel panel, string text) { panel.Children.Add(new TextBlock { Text = text, FontSize = 17, FontWeight = FontWeights.Bold, Margin = new Thickness(4, 14, 4, 8) }); }
    void AddField(StackPanel panel, string label, XElement root, string path, bool numeric = false, bool multiline = false, IEnumerable<string>? suggestions = null)
    {
        var row = new Grid { Margin = new Thickness(0, 2, 0, 2) }; row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(190) }); row.ColumnDefinitions.Add(new ColumnDefinition());
        row.Children.Add(new TextBlock { Text = label, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(4) });
        var value = unit!.Value(root, path);
        Control control;
        Func<string> get;
        if (suggestions != null)
        {
            var combo = new ComboBox { IsEditable = true, ItemsSource = suggestions.Where(s => s != "").Distinct().Order().ToList(), Text = value }; control = combo; get = () => combo.Text;
        }
        else
        {
            var box = new TextBox { Text = value, ToolTip = path, MinHeight = multiline ? 90 : 30, AcceptsReturn = multiline, TextWrapping = multiline ? TextWrapping.Wrap : TextWrapping.NoWrap };
            control = box; get = () => box.Text;
        }
        control.LostKeyboardFocus += (_, _) => Guard(() =>
        {
            if (refreshing || unit == null) return;
            var text = get().Trim();
            if (text == value) return;
            if (numeric && (!double.TryParse(text, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var number) || !double.IsFinite(number))) throw new InvalidOperationException(label + " 请输入数字，使用英文小数点。");
            unit.Set(root, path, text); value = text; Changed(); RefreshTree(); RefreshPreview();
        });
        Grid.SetColumn(control, 1); row.Children.Add(control); panel.Children.Add(row);
    }
    void BuildRecipes()
    {
        if (unit!.Recipe is not { } recipe) { Heading(RecipeFields, "模板没有孕育配方"); RecipeFields.Children.Add(new TextBlock { Text = "此类机体可能使用部署平台生成。可在完整定义中克隆平台与生产配方，或在开发者模式生成测试。", TextWrapping = TextWrapping.Wrap }); return; }
        Heading(RecipeFields, "孕育与解锁");
        AddField(RecipeFields, "配方名称", recipe, "label"); AddField(RecipeFields, "描述", recipe, "description", multiline: true);
        AddField(RecipeFields, "研究前置", recipe, "researchPrerequisite", suggestions: catalog.Definitions.Where(d => d.Type == "ResearchProjectDef").Select(d => d.Id));
        AddField(RecipeFields, "孕育循环数", recipe, "gestationCycles", numeric: true); AddField(RecipeFields, "工作量", recipe, "workAmount", numeric: true);
        Heading(RecipeFields, "材料（继承内容也可修改）");
        foreach (var def in unit.Chain(recipe))
        {
            var ingredients = def.Element("ingredients"); if (ingredients == null) continue;
            foreach (var item in ingredients.Elements("li"))
            {
                AddDirectField(RecipeFields, "材料 / ThingDef", item.Element("filter")?.Element("thingDefs")?.Element("li"));
                AddDirectField(RecipeFields, "数量", item.Element("count"));
            }
            if (ingredients.Attribute("Inherit")?.Value.Equals("false", StringComparison.OrdinalIgnoreCase) == true) break;
        }
        var button = new Button { Content = "添加材料", HorizontalAlignment = HorizontalAlignment.Left };
        button.Click += (_, _) => { MechUnit.Ensure(recipe, "ingredients").Add(new XElement("li", new XElement("filter", new XElement("thingDefs", new XElement("li", "Steel"))), new XElement("count", 10))); Changed(); RefreshUnit(); };
        RecipeFields.Children.Add(button);
        RecipeFields.Children.Add(new TextBlock { Text = "孕育舱、研究列表和配方工作者等完整字段可在“完整定义”编辑。", Foreground = Brushes.LightSlateGray, Margin = new Thickness(4, 12, 4, 4), TextWrapping = TextWrapping.Wrap });
    }
    void AddDirectField(StackPanel panel, string label, XElement? node)
    {
        if (node == null) return;
        var row = new DockPanel(); row.Children.Add(new TextBlock { Text = label, Width = 170, Margin = new Thickness(4) });
        var box = new TextBox { Text = node.Value }; box.LostKeyboardFocus += (_, _) => { if (!refreshing && node.Value != box.Text) { node.Value = box.Text; Changed(); RefreshTree(); RefreshPreview(); } }; row.Children.Add(box); panel.Children.Add(row);
    }
    void RefreshAppearance()
    {
        AppearanceFields.Children.Clear();
        if (unit == null) return;
        var stage = unit.Kind.Element("lifeStages")?.Elements("li").ElementAtOrDefault(StagePicker.SelectedIndex);
        if (stage?.Element("bodyGraphicData") is not { } graphic) return;
        foreach (var (label, name, fallback) in new[] { ("贴图路径", "texPath", ""), ("绘制尺寸", "drawSize", "1"), ("主色（RGB 或 0–1 浮点）", "color", "(1,1,1)"), ("副色", "colorTwo", "(1,1,1)"), ("图形类", "graphicClass", "Graphic_Multi"), ("着色器", "shaderType", "Cutout") })
        {
            // Do not insert optional/default fields until the user actually changes them.
            var row = new DockPanel(); row.Children.Add(new TextBlock { Text = label, Width = 190, Margin = new Thickness(4) });
            var initial = graphic.Element(name)?.Value ?? fallback;
            var input = new TextBox { Text = initial }; input.LostKeyboardFocus += (_, _) => { if (!refreshing && input.Text != initial) { graphic.SetElementValue(name, input.Text); initial = input.Text; Changed(); RefreshTree(); RefreshTextures(); } };
            row.Children.Add(input); AppearanceFields.Children.Add(row);
        }
    }
    void RefreshModules()
    {
        if (unit == null) return;
        ModuleFields.Children.Clear();
        ModulesList.ItemsSource = new[] { "comps", "modExtensions", "verbs", "tools" }.SelectMany(g => unit.List(unit.Race, g).Select(x => new NodeChoice(x, g + " · " + (x.Attribute("Class")?.Value ?? x.Element("label")?.Value ?? x.Element("verbClass")?.Value ?? x.Name.LocalName) + " / " + (x.Parent?.Parent?.Attribute("Name")?.Value ?? "当前定义")))).ToList();
    }
    record NodeChoice(XElement Node, string Label) { public override string ToString() => Label; }
    void ModuleSelected(object sender, SelectionChangedEventArgs e)
    {
        ModuleFields.Children.Clear();
        if (ModulesList.SelectedItem is not NodeChoice choice) return;
        Heading(ModuleFields, "功能参数");
        ModuleFields.Children.Add(new TextBlock { Text = choice.Node.Attribute("Class")?.Value ?? choice.Node.Name.LocalName, Foreground = Brushes.LightSlateGray, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(4, 0, 4, 10) });
        foreach (var leaf in choice.Node.DescendantsAndSelf().Where(x => !x.HasElements))
        {
            if (leaf == choice.Node && leaf.Value == "") continue;
            var path = string.Join(" / ", leaf.AncestorsAndSelf().TakeWhile(x => x != choice.Node).Reverse().Select(x => x.Name.LocalName + (x.Name == "li" ? "[" + (x.ElementsBeforeSelf("li").Count() + 1) + "]" : "")));
            if (path.Length == 0) path = leaf.Name.LocalName;
            ModuleFields.Children.Add(new TextBlock { Text = path, TextWrapping = TextWrapping.Wrap, Foreground = Brushes.LightSlateGray, Margin = new Thickness(4, 8, 4, 2) });
            if (bool.TryParse(leaf.Value, out var enabled))
            {
                var checkbox = new CheckBox { Content = "启用", IsChecked = enabled };
                checkbox.Click += (_, _) => { leaf.Value = checkbox.IsChecked == true ? "true" : "false"; Changed(); RefreshTree(); };
                ModuleFields.Children.Add(checkbox);
                continue;
            }
            var defType = leaf.Name.LocalName switch { "defaultWeapon" or "projectile" or "defaultProjectile" or "thingDef" => "ThingDef", "ability" => "AbilityDef", "damageDef" => "DamageDef", "hediff" or "hediffDef" => "HediffDef", _ => null };
            if (defType != null)
            {
                var choices = catalog.Definitions.Where(d => d.Type == defType && d.Id != "" && !Catalog.IsAbstract(d.Xml)).Select(d => d.Id)
                    .Concat(project.Units.SelectMany(u => u.Docs).Select(d => d.Xml).Where(d => d.Name == defType).Select(d => d.Element("defName")?.Value ?? "")).Where(v => v != "").Distinct().Order().ToList();
                var combo = new ComboBox { IsEditable = true, ItemsSource = choices, Text = leaf.Value };
                combo.LostKeyboardFocus += (_, _) => { if (leaf.Value != combo.Text) { leaf.Value = combo.Text.Trim(); Changed(); RefreshTree(); } };
                ModuleFields.Children.Add(combo);
            }
            else
            {
                var box = new TextBox { Text = leaf.Value, ToolTip = path };
                box.LostKeyboardFocus += (_, _) => Guard(() =>
                {
                    if (leaf.Value == box.Text) return;
                    if (double.TryParse(leaf.Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out _) && (!double.TryParse(box.Text, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var number) || !double.IsFinite(number))) throw new InvalidOperationException("该参数需要数字，使用英文小数点。");
                    leaf.Value = box.Text; Changed(); RefreshTree();
                });
                ModuleFields.Children.Add(box);
            }
        }
    }
    void RefreshTree()
    {
        if (DocPicker.SelectedItem is not EditableDef doc) return;
        XmlTree.Items.Clear();
        TreeViewItem Build(XElement element, int depth)
        {
            var caption = element.Name.LocalName + (element.Attribute("Class") is { } c ? "  [" + c.Value + "]" : "") + (!element.HasElements ? " = " + element.Value : "");
            var node = new TreeViewItem { Header = caption, Tag = element, IsExpanded = depth < 2 };
            foreach (var child in element.Elements()) node.Items.Add(Build(child, depth + 1)); return node;
        }
        XmlTree.Items.Add(Build(doc.Xml, 0)); RawXml.Text = doc.Xml.ToString();
    }
    void RefreshTextures()
    {
        var previous = (TexturePicker.SelectedItem as NodeChoice)?.Node;
        TexturePicker.ItemsSource = unit?.Docs.SelectMany(d => d.Xml.Descendants("texPath").Select(n => new NodeChoice(n, n.Value))).ToList();
        var match = TexturePicker.Items.OfType<NodeChoice>().FirstOrDefault(x => x.Node == previous);
        TexturePicker.SelectedItem = match ?? TexturePicker.Items.OfType<NodeChoice>().FirstOrDefault(); RefreshPreview();
    }
    void RefreshPreview()
    {
        if (Preview == null || TexturePicker.SelectedItem is not NodeChoice choice) return;
        var tex = choice.Node.Value;
        var asset = project.Assets.FirstOrDefault(a => a.Path.Equals(tex + "_" + direction + ".png", StringComparison.OrdinalIgnoreCase)) ?? project.Assets.FirstOrDefault(a => a.Path.Equals(tex + ".png", StringComparison.OrdinalIgnoreCase));
        bool mirror = false;
        if (asset == null && direction == "west") { asset = project.Assets.FirstOrDefault(a => a.Path.Equals(tex + "_east.png", StringComparison.OrdinalIgnoreCase)); mirror = asset != null; }
        var path = asset == null && catalog != null ? catalog.Texture(tex, direction) : null;
        if (direction == "west" && path?.EndsWith("_east.png", StringComparison.OrdinalIgnoreCase) == true) mirror = true;
        try
        {
            byte[]? data = asset?.Bytes() ?? (path != null ? File.ReadAllBytes(path) : null);
            if (data == null) { Preview.Source = null; PreviewInfo.Text = "未找到 PNG（可能由资源包、其他图层或运行时提供）\n" + tex; return; }
            using var stream = new MemoryStream(data); var image = new BitmapImage(); image.BeginInit(); image.CacheOption = BitmapCacheOption.OnLoad; image.StreamSource = stream; image.EndInit(); image.Freeze(); Preview.Source = image;
            Preview.LayoutTransform = new ScaleTransform(mirror ? -Zoom.Value : Zoom.Value, Zoom.Value);
            PreviewInfo.Text = $"{direction.ToUpperInvariant()} · {image.PixelWidth} × {image.PixelHeight}" + (mirror ? " · 镜像" : "") + "\n" + tex;
        }
        catch (Exception e) { Preview.Source = null; PreviewInfo.Text = "贴图读取失败: " + e.Message; }
    }
    void NewProject(object sender, RoutedEventArgs e) => Guard(() => { if (CanLeave()) StartProject(); });
    void OpenProject(object sender, RoutedEventArgs e) => Guard(() =>
    {
        if (!CanLeave()) return;
        var dialog = new OpenFileDialog { Filter = "MechForge 工程|*.json" }; if (dialog.ShowDialog() != true) return;
        var loaded = ForgeProject.Load(dialog.FileName); var next = new Catalog(loaded.GamePath, loaded.DmsPath, loaded.FrameworkPath);
        project = loaded; catalog = next; projectFile = dialog.FileName; unit = null; dirty = false; undo.Clear(); RefreshAll(); snapshot = Serialize(); Status.Text = "已打开 " + projectFile;
    });
    bool Save()
    {
        if (projectFile == null)
        {
            var dialog = new SaveFileDialog { Filter = "MechForge 工程|*.mechforge.json", FileName = "机械体工程.mechforge.json" }; if (dialog.ShowDialog() != true) return false; projectFile = dialog.FileName;
        }
        Serialize(); project.Save(projectFile); dirty = false; Status.Text = "已保存 " + projectFile; return true;
    }
    void SaveProject(object sender, RoutedEventArgs e) => Guard(() => { KeyboardFocusClear(); Save(); });
    void Undo(object sender, RoutedEventArgs e) => Guard(() => { if (undo.Count == 0) return; snapshot = undo.Pop(); project = JsonSerializer.Deserialize<ForgeProject>(snapshot)!; var id = unit?.Id; unit = project.Units.FirstOrDefault(u => u.Id == id); dirty = true; RefreshAll(); Status.Text = "已撤销上一步"; });
    void MetadataChanged(object sender, RoutedEventArgs e) { if (refreshing) return; project.Name = ModName.Text; project.PackageId = ModId.Text; project.Author = ModAuthor.Text; Changed(); }
    void SelectUnit(object sender, SelectionChangedEventArgs e) { if (refreshing) return; unit = UnitsList.SelectedItem as MechUnit; RefreshUnit(); }
    void AddUnit(object sender, RoutedEventArgs e) => Guard(() =>
    {
        if (catalog == null) throw new InvalidOperationException("请先在路径设置中选择游戏和 DMS 目录。");
        var choice = Choose("选择 DMS 机械体模板", catalog.Templates); if (choice == null) return;
        var id = Prompt("新机械体 ID", "只能使用英文字母、数字与下划线，需唯一。", "Custom_" + choice.Race.Id); if (id == null) return;
        if (project.Units.Any(u => u.Id == id)) throw new InvalidOperationException("工程中已存在该 ID。");
        unit = MechUnit.Create(catalog, choice, id); project.Units.Add(unit); Changed(); RefreshAll();
    });
    void DeleteUnit(object sender, RoutedEventArgs e) { if (unit == null) return; if (MessageBox.Show(this, "删除工程中的 " + unit.Id + "？可撤销。", "删除", MessageBoxButton.OKCancel) != MessageBoxResult.OK) return; project.Units.Remove(unit); unit = null; Changed(); RefreshAll(); }
    void StageChanged(object sender, SelectionChangedEventArgs e) { if (refreshing) return; RefreshAppearance(); if (unit?.Kind.Element("lifeStages")?.Elements("li").ElementAtOrDefault(StagePicker.SelectedIndex)?.Descendants("texPath").FirstOrDefault() is { } tex) TexturePicker.SelectedItem = TexturePicker.Items.OfType<NodeChoice>().FirstOrDefault(x => x.Node == tex); }
    void TextureChanged(object sender, SelectionChangedEventArgs e) { if (!refreshing) RefreshPreview(); }
    void DirectionChanged(object sender, RoutedEventArgs e) { direction = (string)((Button)sender).Tag; RefreshPreview(); }
    void ZoomChanged(object sender, RoutedPropertyChangedEventArgs<double> e) { if (!refreshing) RefreshPreview(); }
    void DuplicateStage(object sender, RoutedEventArgs e)
    {
        if (unit?.Kind.Element("lifeStages") is not { } stages || stages.Elements("li").ElementAtOrDefault(StagePicker.SelectedIndex)?.Element("bodyGraphicData") is not { } graphic) return;
        foreach (var stage in stages.Elements("li")) if (stage.Element("bodyGraphicData") != graphic) { stage.Element("bodyGraphicData")?.Remove(); stage.Add(new XElement(graphic)); }
        Changed(); RefreshUnit();
    }
    void ImportTexture(object sender, RoutedEventArgs e) => Guard(() =>
    {
        if (unit == null) return;
        var graphic = unit.Kind.Element("lifeStages")?.Elements("li").ElementAtOrDefault(StagePicker.SelectedIndex)?.Element("bodyGraphicData");
        if (graphic == null) throw new InvalidOperationException("请先选择一个带 bodyGraphicData 的外观阶段。");
        var dialog = new OpenFileDialog { Filter = "PNG 贴图|*.png" }; if (dialog.ShowDialog() != true) return;
        var data = File.ReadAllBytes(dialog.FileName);
        if (data.Length > 20_000_000 || data.Length < 24 || !data.Take(8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })) throw new InvalidOperationException("请选择 20 MB 以内的有效 PNG。");
        using (var stream = new MemoryStream(data)) _ = new PngBitmapDecoder(stream, BitmapCreateOptions.PreservePixelFormat, BitmapCacheOption.OnLoad);
        var suffix = (string)((Button)sender).Tag;
        var tex = "MechForge/" + unit.Id + "/stage" + StagePicker.SelectedIndex;
        var target = tex + (suffix == "single" ? "" : "_" + suffix) + ".png";
        project.Assets.RemoveAll(a => a.Path.Equals(target, StringComparison.OrdinalIgnoreCase)); project.Assets.Add(new TextureAsset { Path = target, Base64 = Convert.ToBase64String(data) });
        graphic.SetElementValue("texPath", tex); graphic.SetElementValue("graphicClass", suffix == "single" ? "Graphic_Single" : "Graphic_Multi");
        Changed(); RefreshAppearance(); RefreshTextures(); RefreshTree();
        direction = suffix == "single" ? "south" : suffix; RefreshPreview();
    });
    void DocChanged(object sender, SelectionChangedEventArgs e) { if (!refreshing) RefreshTree(); }
    void NodeSelected(object sender, RoutedPropertyChangedEventArgs<object> e)
    {
        if ((e.NewValue as TreeViewItem)?.Tag is not XElement x) return;
        selected = x; NodeName.Text = x.Name.LocalName; NodeValue.Text = x.HasElements ? "（容器节点，请选择子项）" : x.Value; NodeValue.IsReadOnly = x.HasElements;
        NodeAttributes.Text = string.Join("\n", x.Attributes().Select(a => a.Name + "=" + a.Value)); NodePath.Text = string.Join(" / ", x.AncestorsAndSelf().Reverse().Select(a => a.Name.LocalName));
        if (x.Name == "texPath") TexturePicker.SelectedItem = TexturePicker.Items.OfType<NodeChoice>().FirstOrDefault(c => c.Node == x);
    }
    void ApplyNode(object sender, RoutedEventArgs e) => Guard(() =>
    {
        if (selected == null) return;
        var replacement = new XElement(selected); replacement.Name = System.Xml.XmlConvert.VerifyName(NodeName.Text.Trim());
        if (!replacement.HasElements) replacement.Value = NodeValue.Text;
        replacement.RemoveAttributes();
        foreach (var line in NodeAttributes.Text.Split('\n').Select(x => x.Trim()).Where(x => x != ""))
        {
            var pos = line.IndexOf('='); if (pos <= 0) throw new InvalidOperationException("属性需按 名称=值 填写。");
            replacement.SetAttributeValue(System.Xml.XmlConvert.VerifyName(line[..pos].Trim()), line[(pos + 1)..].Trim());
        }
        if (selected.Parent == null && DocPicker.SelectedItem is EditableDef doc) doc.Replace(replacement); else selected.ReplaceWith(replacement);
        Changed(); RefreshUnit();
    });
    void ApplyXml(object sender, RoutedEventArgs e) => Guard(() => { if (DocPicker.SelectedItem is not EditableDef doc) return; var xml = Catalog.Parse(RawXml.Text); if (xml.Name == "Defs") throw new InvalidOperationException("此处需输入单个定义，不包含外层 Defs。"); doc.Replace(xml); Changed(); RefreshUnit(); });
    void AddNode(object sender, RoutedEventArgs e) => Guard(() => { if (selected == null) return; var name = Prompt("添加子节点", "节点名称（列表条目使用 li）", "li"); if (name == null) return; System.Xml.XmlConvert.VerifyName(name); if (!selected.HasElements && selected.Value.Trim() != "") throw new InvalidOperationException("叶节点已有值，不能直接加入子节点；请先清空其值。"); selected.Add(new XElement(name)); Changed(); RefreshTree(); });
    void DuplicateNode(object sender, RoutedEventArgs e) { if (selected?.Parent == null) return; selected.AddAfterSelf(new XElement(selected)); Changed(); RefreshTree(); }
    void RemoveNode(object sender, RoutedEventArgs e) { if (selected?.Parent == null) return; selected.Remove(); selected = null; Changed(); RefreshUnit(); }
    void AddModule(object sender, RoutedEventArgs e) => Guard(() =>
    {
        if (unit == null) return;
        var choices = catalog.Definitions.Where(d => d.Mod is "Aoba.DeadManSwitch.Core" or "AOBA.Framework").SelectMany(d => new[] { "comps", "modExtensions", "verbs", "tools" }.SelectMany(g => d.Xml.Element(g)?.Elements().Select(n => new NodeChoice(n, g + " · " + (n.Attribute("Class")?.Value ?? n.Element("verbClass")?.Value ?? n.Element("label")?.Value ?? n.Name.LocalName) + " / " + (d.Id != "" ? d.Id : d.Xml.Attribute("Name")?.Value))) ?? [])).ToList();
        var choice = Choose("DMS / FFF 功能库 · 搜索组件类或模板名称", choices); if (choice == null) return;
        var group = choice.Node.Parent!.Name.LocalName;
        var cls = choice.Node.Attribute("Class")?.Value;
        if (cls != null && unit.Chain(unit.Race).SelectMany(x => x.Element(group)?.Elements() ?? []).Any(n => n.Attribute("Class")?.Value == cls)) throw new InvalidOperationException("此类组件已存在，请编辑现有功能，避免重复组件引发问题。");
        MechUnit.Ensure(unit.Race, group).Add(new XElement(choice.Node)); Changed(); RefreshUnit();
    });
    void RemoveModule(object sender, RoutedEventArgs e) { if (ModulesList.SelectedItem is not NodeChoice choice) return; choice.Node.Remove(); Changed(); RefreshUnit(); }
    void InspectModule(object sender, RoutedEventArgs e)
    {
        if (ModulesList.SelectedItem is not NodeChoice choice || unit == null) return;
        var doc = unit.Docs.First(d => choice.Node.AncestorsAndSelf().Contains(d.Xml)); DocPicker.SelectedItem = doc; EditorTabs.SelectedIndex = 4;
        bool Select(ItemsControl list) { foreach (var item in list.Items.OfType<TreeViewItem>()) { if (item.Tag == choice.Node) { item.IsSelected = true; item.BringIntoView(); return true; } if (Select(item)) { item.IsExpanded = true; return true; } } return false; }
        Select(XmlTree);
    }
    void CloneLinkedDef(object sender, RoutedEventArgs e) => Guard(() =>
    {
        if (unit == null) return;
        var choice = Choose("克隆关联定义 · 武器 / 技能 / 身体 / 研究等", catalog.Definitions.Where(d => d.Id != "" && !Catalog.IsAbstract(d.Xml)).Select(d => new NodeChoice(d.Xml, d.Type + " · " + d.Id + " / " + d.Label)).ToList()); if (choice == null) return;
        var oldId = choice.Node.Element("defName")!.Value; var newId = Prompt("新定义 ID", "克隆后，请将组件中的原引用改成这个新 ID。", unit.Id + "_" + oldId); if (newId == null) return;
        System.Xml.XmlConvert.VerifyName(newId);
        var copy = new XElement(choice.Node); copy.SetElementValue("defName", newId); copy.Attribute("Name")?.Remove();
        var source = catalog.Definitions.First(d => d.Xml == choice.Node);
        unit.Docs.Add(new EditableDef { Role = "关联定义", SourceFile = source.File, SourceMod = source.Mod, Content = copy.ToString() }); Changed(); RefreshUnit(); DocPicker.SelectedItem = unit.Docs.Last(); EditorTabs.SelectedIndex = 4;
        Log.Text = "已克隆 " + oldId + " → " + newId + "\n请将所需组件的引用改为新 ID，其他机械体不会自动更换。若定义来自其他 DLC，应启用其依赖。";
    });
    void Validate(object sender, RoutedEventArgs e) => Guard(() => { KeyboardFocusClear(); Log.Text = string.Join("\n\n", Exporter.Validate(project, catalog)); Status.Text = "静态检查完成 · 游戏内运行仍需验证"; });
    void Export(object sender, RoutedEventArgs e) => Guard(() =>
    {
        KeyboardFocusClear();
        var dialog = new OpenFolderDialog { Title = "选择导出位置（会创建新目录与 ZIP）", InitialDirectory = Directory.Exists(home) ? home : AppContext.BaseDirectory }; if (dialog.ShowDialog() != true) return;
        var folder = Exporter.Export(project, catalog, dialog.FolderName); Log.Text = "导出成功\n" + folder + "\n\n另附 ZIP、源工程、依赖与静态检查报告。\n将完整目录复制到游戏 Mods 中，在 DMS2 之后启用。"; Status.Text = "已导出 · " + folder;
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", folder) { UseShellExecute = true });
    });
    void Settings(object sender, RoutedEventArgs e) => Guard(() =>
    {
        var game = Prompt("游戏路径", "选择包含 Version.txt 的 RimWorld 1.7 根目录", catalog?.Game ?? @"D:\Game\STEAM\steamapps\common\RimWorld"); if (game == null) return;
        var dms = Prompt("DMS2 路径", "包含 About 文件夹的 DMS2 根目录", catalog?.Dms ?? ""); if (dms == null) return;
        var fff = Prompt("框架路径", "包含 About 文件夹的 Fortified Features Framework 根目录", catalog?.Framework ?? ""); if (fff == null) return;
        var next = new Catalog(game, dms, fff); catalog = next; project.GamePath = game; project.DmsPath = dms; project.FrameworkPath = fff;
        File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "paths.json"), JsonSerializer.Serialize(new[] { game, dms, fff })); Changed(); RefreshAll(); EnvironmentLabel.Text = $"RimWorld {catalog.Version} · {catalog.Templates.Count} 个模板";
    });
    T? Choose<T>(string title, IEnumerable<T> choices) where T : class
    {
        var window = new Window { Owner = this, Title = title, Width = 840, Height = 650, WindowStartupLocation = WindowStartupLocation.CenterOwner };
        var dock = new DockPanel { Margin = new Thickness(14) }; var filter = new TextBox { Margin = new Thickness(0, 0, 0, 10), ToolTip = "搜索名称、ID 或类名" }; DockPanel.SetDock(filter, Dock.Top); dock.Children.Add(filter);
        var ok = new Button { Content = "选择", HorizontalAlignment = HorizontalAlignment.Right, MinWidth = 100 }; DockPanel.SetDock(ok, Dock.Bottom); dock.Children.Add(ok);
        var list = new ListBox(); dock.Children.Add(list); var all = choices.ToList(); list.ItemsSource = all;
        filter.TextChanged += (_, _) => list.ItemsSource = all.Where(x => x.ToString()?.Contains(filter.Text, StringComparison.OrdinalIgnoreCase) == true).ToList();
        ok.Click += (_, _) => { if (list.SelectedItem != null) window.DialogResult = true; };
        list.MouseDoubleClick += (_, _) => { if (list.SelectedItem != null) window.DialogResult = true; }; window.Content = dock;
        return window.ShowDialog() == true ? list.SelectedItem as T : null;
    }
    string? Prompt(string title, string label, string initial)
    {
        var window = new Window { Owner = this, Title = title, Width = 650, SizeToContent = SizeToContent.Height, WindowStartupLocation = WindowStartupLocation.CenterOwner, ResizeMode = ResizeMode.NoResize };
        var stack = new StackPanel { Margin = new Thickness(18) }; stack.Children.Add(new TextBlock { Text = label, TextWrapping = TextWrapping.Wrap }); var box = new TextBox { Text = initial, Margin = new Thickness(0, 12, 0, 12) }; stack.Children.Add(box);
        var ok = new Button { Content = "确定", IsDefault = true, HorizontalAlignment = HorizontalAlignment.Right, MinWidth = 100 }; ok.Click += (_, _) => window.DialogResult = true; stack.Children.Add(ok); window.Content = stack;
        window.Loaded += (_, _) => { box.Focus(); box.SelectAll(); }; return window.ShowDialog() == true ? box.Text.Trim() : null;
    }
    public void RenderTest(string[] args)
    {
        var output = Path.GetFullPath(args.SkipWhile(a => a != "--output").Skip(1).FirstOrDefault() ?? Path.Combine(AppContext.BaseDirectory, "ui-test"));
        Directory.CreateDirectory(output);
        unit = MechUnit.Create(catalog, catalog.Templates.First(t => t.Race.Id == "DMS_Mech_Hyrax"), "MF_PreviewHyrax");
        unit.Set(unit.Race, "label", "自定义蹄兔 · 侦察型");
        unit.Set(unit.Kind, "label", "自定义蹄兔 · 侦察型");
        project.Units.Add(unit); RefreshAll();
        Log.Text = $"{catalog.Version}\n\n{catalog.Templates.Count} 个 DMS 模板\n\n工程独立继承链已建立\n\n示例：轻型履带机械体\n\n支持属性 / 工作类型 / 炮塔 / 可换装武器 / 贴图 / 孕育配方\n\n动态行为与图层需在游戏中验证。";
        Status.Text = "界面渲染测试 · 当前参数来自本地 DMS2";
        void Capture(string file)
        {
            UpdateLayout();
            var bitmap = new RenderTargetBitmap((int)ActualWidth, (int)ActualHeight, 96, 96, PixelFormats.Pbgra32);
            bitmap.Render(this); var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bitmap));
            using var stream = File.Create(Path.Combine(output, file)); encoder.Save(stream);
        }
        Capture("editor-basic.png");
        EditorTabs.SelectedIndex = 1; UpdateLayout(); Capture("editor-appearance.png");
        EditorTabs.SelectedIndex = 2;
        ModulesList.SelectedItem = ModulesList.Items.OfType<NodeChoice>().FirstOrDefault(x => x.Node.Descendants("defaultWeapon").Any()) ?? ModulesList.Items.OfType<NodeChoice>().FirstOrDefault();
        UpdateLayout(); Capture("editor-functions.png");
        if (ModuleFields.Children.Count < 2) throw new InvalidOperationException("功能参数表单未生成。");
        EditorTabs.SelectedIndex = 4; UpdateLayout(); Capture("editor-definitions.png");
        File.WriteAllText(Path.Combine(output, "ui-results.txt"), $"Templates: {catalog.Templates.Count}\nBasic controls: {BasicFields.Children.Count}\nAppearance controls: {AppearanceFields.Children.Count}\nModule controls: {ModuleFields.Children.Count}\nDefinition tree: {XmlTree.Items.Count}\nPreview loaded: {Preview.Source != null}\n");
        dirty = false;
    }
}
