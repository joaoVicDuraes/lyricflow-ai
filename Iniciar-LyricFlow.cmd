@echo off
setlocal
set "project=%~dp0"
if not exist "%project%server.js" set "project=%~dp0LyricFlow\"
if not exist "%project%server.js" set "project=C:\Users\jovem\Documents\Codex\2026-11-26\https-share-gemini-google-yaqimgq3ym5p-https\outputs\LyricFlow\"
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
