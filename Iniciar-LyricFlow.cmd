@echo off
setlocal
set "project=%~dp0"
if not exist "%project%server.js" set "project=%~dp0LyricFlow\"
if not exist "%project%server.js" (
  echo Nao encontrei server.js. Coloque este arquivo na pasta do LyricFlow.
  pause
  exit /b 1
)
cd /d "%project%" || exit /b 1
if exist ".env" (
  node --env-file=".env" server.js
) else (
  node server.js
)
if errorlevel 1 pause
