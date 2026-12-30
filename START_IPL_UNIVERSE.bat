@echo off
title IPL Universe — SIM IPL 2027
cd /d "%~dp0"

echo.
echo ============================================
echo   IPL UNIVERSE — Starting Local Server...
echo ============================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js is not installed!
  echo Please install Node.js 22 or newer from: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Your Node.js version is too old.
  echo Please install the latest LTS version from: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\ws" (
  echo Installing dependencies ^(first-time setup, takes ~1 min^)...
  call npm.cmd install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] Failed to install dependencies.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo Building frontend...
  call npm.cmd run build
)

echo Launching browser at http://localhost:4000 ...
start "" cmd /c "timeout /t 8 /nobreak >nul && start http://localhost:4000"

echo Server running! Keep this window open while playing.
echo Press Ctrl+C to stop.
echo.
call npm.cmd start
pause
