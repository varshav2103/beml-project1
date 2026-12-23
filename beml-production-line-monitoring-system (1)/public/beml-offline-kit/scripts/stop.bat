@echo off
REM BEML Production Line Monitoring System — Shutdown Script
echo Stopping BEML Local Production Server...
taskkill /FI "WINDOWTITLE eq BEML_Flask_Server*" /T /F >nul 2>&1
echo Local server stopped. All saved PostgreSQL data remains intact on disk.
pause
