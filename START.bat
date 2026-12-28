@echo off
setlocal
title Tuuux AI Launcher
cd /d "%~dp0"

echo.
echo  ======================================
echo           TUUUX AI - START
echo  ======================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    where py >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] Python 3 is not installed or not in PATH.
        echo Install Python 3.11+ from https://www.python.org/downloads/
        echo During installation, enable "Add Python to PATH".
        pause
        exit /b 1
    )
)

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js and npm are not installed or not in PATH.
    echo Install Node.js 20+ from https://nodejs.org/
    pause
    exit /b 1
)

if not exist "backend\run_backend.bat" (
    echo [ERROR] Backend launcher is missing.
    pause
    exit /b 1
)
if not exist "frontend\run_frontend.bat" (
    echo [ERROR] Frontend launcher is missing.
    pause
    exit /b 1
)

echo Starting backend and frontend in separate windows...
start "Tuuux AI Backend" "%ComSpec%" /k ""%~dp0backend\run_backend.bat""
start "Tuuux AI Frontend" "%ComSpec%" /k ""%~dp0frontend\run_frontend.bat""

echo Waiting for the development server...
timeout /t 8 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Tuuux AI should open in your browser.
echo Keep both terminal windows open while using the app.
echo To stop it, close the Backend and Frontend windows.
echo.
pause
