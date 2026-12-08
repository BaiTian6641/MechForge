@echo off
setlocal
cd /d "%~dp0.."
set "APPDATA=%CD%\.tools\appdata"
set "DOTNET_CLI_HOME=%CD%\.tools\cli"
set "DOTNET_ROOT=%CD%\.tools\dotnet10"
set "DOTNET_CLI_TELEMETRY_OPTOUT=1"
"%DOTNET_ROOT%\dotnet.exe" publish "MechForge\MechForge.csproj" -c Release --self-contained false --configfile "MechForge\NuGet.Config" -o "MechForge\app" -v minimal
if errorlevel 1 exit /b 1
"%DOTNET_ROOT%\dotnet.exe" "MechForge\app\MechForge.dll" --self-test --output "MechForge\test-results"
if errorlevel 1 exit /b 1
"%DOTNET_ROOT%\dotnet.exe" "MechForge\app\MechForge.dll" --ui-test --output "MechForge\test-results"
if errorlevel 1 exit /b 1
echo Tests passed.
pause
