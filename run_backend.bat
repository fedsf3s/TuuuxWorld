@echo off
setlocal
cd /d "%~dp0"

echo.
echo [Tuuux AI] Preparing Python backend...

if not exist ".venv\Scripts\python.exe" (
    where py >nul 2>nul
    if not errorlevel 1 (
        py -3 -m venv .venv
    ) else (
        python -m venv .venv
    )
    if errorlevel 1 (
        echo [ERROR] Could not create Python virtual environment.
        pause
        exit /b 1
    )
)

call ".venv\Scripts\activate.bat"
if errorlevel 1 (
    echo [ERROR] Could not activate Python virtual environment.
    pause
    exit /b 1
)

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo Created backend\.env from .env.example
)

python -m pip install --upgrade pip
pip install -r requirements.txt
if errorlevel 1 (
    echo [ERROR] Could not install backend dependencies.
    pause
    exit /b 1
)

echo.
echo Backend is starting at http://127.0.0.1:8000
echo Press Ctrl+C to stop the backend.
uvicorn app.main:app --reload --port 8000
pause
