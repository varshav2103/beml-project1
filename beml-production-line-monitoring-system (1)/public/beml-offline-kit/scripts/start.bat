@echo off
REM BEML Production Line Monitoring System — Windows Offline Startup Script
echo Starting BEML Production Line Monitoring System...

REM 1. Ensure local PostgreSQL service is running
for /f "tokens=*" %%S in ('sc query state^= all ^| findstr /i "SERVICE_NAME: postgresql"') do (
    for /f "tokens=2" %%N in ("%%S") do (
        echo Checking PostgreSQL service: %%N
        net start "%%N" >nul 2>&1
    )
)

REM 2. Start local Flask server (serves static Angular build + REST API)
cd /d "%~dp0..\backend"
call venv\Scripts\activate.bat
start "BEML_Flask_Server" /min python run.py

REM 3. Wait 3 seconds and open local dashboard in default browser
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:5000"

echo BEML Dashboard is running offline at http://127.0.0.1:5000
