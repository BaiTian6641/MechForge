using Verse;
using RimWorld;
using System.IO;

namespace MechForge.Testing;
[StaticConstructorOnStartup]
public static class Probe
{
    internal static void Record(string text)
    {
        File.AppendAllText(Path.Combine(Path.GetDirectoryName(typeof(Probe).Assembly.Location)!, "runtime-evidence.txt"), DateTime.UtcNow.ToString("O") + " " + text + "\n");
    }
    static Probe()
    {
        try
        {
            var race = DefDatabase<ThingDef>.GetNamed("MF_CustomHyrax", false);
            var kind = DefDatabase<PawnKindDef>.GetNamed("MF_CustomHyrax", false);
            var recipe = DefDatabase<RecipeDef>.GetNamed("MF_CustomHyrax_Gestate", false);
            if (race == null || kind == null || recipe == null) throw new Exception("Missing race, kind or gestation recipe");
            if (kind.race != race) throw new Exception("PawnKind race mismatch");
            if (Math.Abs(race.GetStatValueAbstract(StatDefOf.MoveSpeed) - 5.25f) > .001f) throw new Exception("MoveSpeed override not loaded");
            if (!recipe.products.Any(x => x.thingDef == race)) throw new Exception("Gestation product mismatch");
            var errors = race.ConfigErrors().Concat(kind.ConfigErrors()).Concat(recipe.ConfigErrors()).ToArray();
            if (errors.Length > 0) throw new Exception("ConfigErrors: " + string.Join(" | ", errors));
            var message = "DEFS_PASS race=" + race.defName + " kind=" + kind.defName + " recipe=" + recipe.defName + " body=" + race.race.body.defName + " comps=" + race.comps.Count;
            Log.Message("[MECHFORGE-PROBE] " + message); Record(message);
            Record("SAVE_DATA=" + GenFilePaths.SaveDataFolderPath);
            var allErrors = DefDatabase<ThingDef>.AllDefs.Where(x => x.defName.StartsWith("MFTest_")).SelectMany(x => x.ConfigErrors().Select(e => x.defName + ": " + e))
                .Concat(DefDatabase<PawnKindDef>.AllDefs.Where(x => x.defName.StartsWith("MFTest_")).SelectMany(x => x.ConfigErrors().Select(e => x.defName + ": " + e)))
                .Concat(DefDatabase<RecipeDef>.AllDefs.Where(x => x.defName.StartsWith("MFTest_")).SelectMany(x => x.ConfigErrors().Select(e => x.defName + ": " + e))).ToArray();
            Record("ALL_TEMPLATES_CONFIG " + DefDatabase<PawnKindDef>.AllDefs.Count(x => x.defName.StartsWith("MFTest_")) + " errors=" + allErrors.Length + " " + string.Join(" | ", allErrors));
            LongEventHandler.ExecuteWhenFinished(() => Record("QUICKSTART=" + QuickStarter.CheckQuickStart()));
        }
        catch (Exception ex) { Log.Error("[MECHFORGE-PROBE] DEFS_FAIL " + ex); Record("DEFS_FAIL " + ex); }
    }
}
public class RuntimeProbe : GameComponent
{
    Pawn? testPawn;
    int startedAt;
    bool finished;
    public RuntimeProbe(Game game) { }
    public override void StartedNewGame()
    {
        try
        {
            var map = Find.CurrentMap;
            var kind = DefDatabase<PawnKindDef>.GetNamed("MF_CustomHyrax");
            var pawn = PawnGenerator.GeneratePawn(kind, Faction.OfPlayer);
            GenSpawn.Spawn(pawn, CellFinder.RandomClosewalkCellNear(map.Center, map, 10), map);
            testPawn = pawn; startedAt = Find.TickManager.TicksGame;
            var message = "MAP_SPAWN_PASS " + pawn.ThingID + " comps=" + pawn.AllComps.Count + " health=" + pawn.health.summaryHealth.SummaryHealthPercent + " speed=" + pawn.GetStatValue(StatDefOf.MoveSpeed) + " faction=" + pawn.Faction?.def.defName;
            Log.Message("[MECHFORGE-PROBE] " + message); Probe.Record(message);
            Find.TickManager.CurTimeSpeed = TimeSpeed.Superfast;
            LongEventHandler.ExecuteWhenFinished(() =>
            {
                try { for (int i = 0; i < 240 && !finished; i++) Find.TickManager.DoSingleTick(); }
                catch (Exception ex) { Probe.Record("MANUAL_TICK_FAIL " + ex); UnityEngine.Application.Quit(); }
            });
        }
        catch (Exception ex) { Log.Error("[MECHFORGE-PROBE] SPAWN_FAIL " + ex); Probe.Record("MAP_SPAWN_FAIL " + ex); UnityEngine.Application.Quit(); }
    }
    public override void GameComponentTick()
    {
        if (finished || testPawn == null || Find.TickManager.TicksGame < startedAt + 240) return;
        finished = true;
        try
        {
            Probe.Record("TICK_PASS 240 spawned=" + testPawn.Spawned + " alive=" + !testPawn.Dead + " comps=" + string.Join(",", testPawn.AllComps.Select(c => c.GetType().FullName)));
            GameDataSaveLoader.SaveGame("MechForge_Validation");
            Probe.Record("SAVE_PASS " + File.Exists(GenFilePaths.FilePathForSavedGame("MechForge_Validation")));
        }
        catch (Exception ex) { Probe.Record("RUNTIME_FAIL " + ex); }
        finally { UnityEngine.Application.Quit(); }
    }
    public override void GameComponentUpdate()
    {
        if (!finished && testPawn != null && Find.TickManager.CurTimeSpeed == TimeSpeed.Paused) Find.TickManager.CurTimeSpeed = TimeSpeed.Superfast;
    }
}
