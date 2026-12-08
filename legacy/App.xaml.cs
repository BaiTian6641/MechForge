using System.IO;
using System.Windows;

namespace MechForge;
public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        try
        {
            if (e.Args.Contains("--self-test"))
            {
                var code = SelfTest.Run(e.Args);
                Shutdown(code);
                return;
            }
            DispatcherUnhandledException += (_, a) => { MessageBox.Show(a.Exception.Message, "MechForge"); a.Handled = true; };
            var window = new MainWindow();
            MainWindow = window;
            window.Show();
            if (e.Args.Contains("--ui-test"))
            {
                var timer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
                timer.Tick += (_, _) =>
                {
                    timer.Stop();
                    try { window.RenderTest(e.Args); Shutdown(0); }
                    catch (Exception ex) { File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "ui-test-error.txt"), ex.ToString()); Shutdown(1); }
                };
                timer.Start();
            }
        }
        catch (Exception ex)
        {
            File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "startup-error.txt"), ex.ToString());
            if (!e.Args.Contains("--self-test")) MessageBox.Show(ex.ToString(), "启动失败");
            Shutdown(1);
        }
    }
}
