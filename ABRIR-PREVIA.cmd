@echo off
setlocal
cd /d "%~dp0"
set "HIRLY_NODE=node"
where node >nul 2>nul
if not errorlevel 1 goto launch
set "HIRLY_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if exist "%HIRLY_NODE%" goto launch
echo Instale Node.js 22 para abrir a previa local.
pause
exit /b 1
:launch
echo Acesse http://127.0.0.1:8787 depois de aparecer Hirly local.
"%HIRLY_NODE%" scripts\serve-preview.js
if errorlevel 1 pause
