@echo off
setlocal
set "project=%~dp0"
if not exist "%project%package.json" set "project=%~dp0LyricFlow\"
if not exist "%project%package.json" (
  echo Nao encontrei package.json. Coloque este arquivo na pasta do LyricFlow.
  pause
  exit /b 1
)
cd /d "%project%" || exit /b 1
if not exist "node_modules" (
  echo Instalando dependencias na primeira execucao...
  call npm install || (pause & exit /b 1)
)
call npm run dev
if errorlevel 1 pause
