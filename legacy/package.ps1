$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$out = Join-Path $projectRoot 'release'
$stage = Join-Path $out ('MechForge-0.1-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$sourceFiles = @('MechForge.csproj','NuGet.Config','App.xaml','App.xaml.cs','Model.cs','Export.cs','MainWindow.xaml','MainWindow.xaml.cs','README.md','验证报告.md','启动编辑器.cmd','构建与测试.cmd','package.ps1')
foreach ($name in $sourceFiles) { Copy-Item -LiteralPath (Join-Path $projectRoot $name) -Destination $stage }
foreach ($name in @('app','Examples')) { Copy-Item -LiteralPath (Join-Path $projectRoot $name) -Destination $stage -Recurse }
New-Item -ItemType Directory -Path (Join-Path $stage 'GameProbe'),(Join-Path $stage 'test-results') -Force | Out-Null
foreach ($name in @('Probe.cs','GameProbe.csproj')) { Copy-Item -LiteralPath (Join-Path $projectRoot ('GameProbe/' + $name)) -Destination (Join-Path $stage 'GameProbe') }
$reports = @('results.json','ui-results.txt','runtime-evidence-final.txt','DMS-content-inventory.txt','game-runtime.log','game-baseline.log','editor-basic.png','editor-appearance.png','editor-functions.png','editor-definitions.png')
foreach ($name in $reports) { Copy-Item -LiteralPath (Join-Path $projectRoot ('test-results/' + $name)) -Destination (Join-Path $stage 'test-results') }
$zip = Join-Path $out ('MechForge-0.1-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.zip')
Compress-Archive -LiteralPath $stage -DestinationPath $zip -CompressionLevel Optimal
Get-Item -LiteralPath $zip | Select-Object FullName,Length
