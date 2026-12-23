@echo off
REM BEML Production Line Monitoring System — First-Time Windows Offline Setup
echo ===============================================================
echo   BEML PRODUCTION LINE MONITORING SYSTEM — OFFLINE SETUP
echo ===============================================================

set DB_NAME=beml_production
set PGUSER=postgres

echo [1/4] Creating Python virtual environment...
cd /d "%~dp0..\backend"
python -m venv venv
call venv\Scripts\activate.bat
pip install -r requirements.txt

echo [2/4] Initializing PostgreSQL database (%DB_NAME%)...
psql -U %PGUSER% -c "CREATE DATABASE %DB_NAME%;" 2>nul
psql -U %PGUSER% -d %DB_NAME% -f "%~dp0..\database\schema.sql"
psql -U %PGUSER% -d %DB_NAME% -f "%~dp0..\database\seed_data.sql"

echo [3/4] Running Flask database migrations...
set FLASK_APP=run.py
flask db init 2>nul
flask db migrate -m "Initial BEML schema" 2>nul
flask db upgrade 2>nul

echo [4/4] Setup complete. Run scripts\start.bat to launch the dashboard offline.
pause
