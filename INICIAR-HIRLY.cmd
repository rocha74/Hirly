@echo off
setlocal
cd /d "%~dp0"
set "HIRLY_PNPM=pnpm"
where pnpm >nul 2>nul
if not errorlevel 1 goto checknode
set "HIRLY_PNPM=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\bin\fallback\pnpm.cmd"
if exist "%HIRLY_PNPM%" goto checknode
echo Instale Node.js e pnpm, ou execute pelo terminal do Codex.
pause
exit /b 1
:checknode
where node >nul 2>nul
if not errorlevel 1 goto install
if not exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" goto missingnode
set "PATH=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin;%PATH%"
:install
if exist node_modules goto start
call "%HIRLY_PNPM%" install --frozen-lockfile
if errorlevel 1 goto failed
:start
echo Abrindo o Hirly local. Escolha Explorar demonstracao para usar dados ficticios.
call "%HIRLY_PNPM%" web
if errorlevel 1 goto failed
exit /b 0
:missingnode
echo Node.js nao foi encontrado. Instale Node.js 22 para continuar.
pause
exit /b 1
:failed
echo Nao foi possivel iniciar. Consulte README.md e a mensagem acima.
pause
exit /b 1
