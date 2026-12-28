@echo off
setlocal
cd /d "%~dp0"

echo.
echo [Tuuux AI] Preparing frontend...

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm not found. Install Node.js 20+ from https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Installing frontend packages for the first run...
    npm install
    if errorlevel 1 (
        echo [ERROR] Could not install frontend packages.
        pause
        exit /b 1
    )
)

echo.
echo Frontend is starting at http://localhost:5173
echo Press Ctrl+C to stop the frontend.
npm run dev -- --host 127.0.0.1
pause
