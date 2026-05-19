@echo off
setlocal

set "SCRIPT_DIR=%~dp0"
powershell -ExecutionPolicy Bypass -File "%SCRIPT_DIR%start-docker.ps1"

if errorlevel 1 (
  echo.
  echo Docker startup failed.
  pause
  exit /b 1
)

echo.
echo Docker startup finished.
pause
