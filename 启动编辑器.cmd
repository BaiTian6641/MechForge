@echo off
setlocal
if exist "%~dp0..\.tools\dotnet10\dotnet.exe" set "DOTNET_ROOT=%~dp0..\.tools\dotnet10"
start "" "%~dp0app\MechForge.exe"
