@echo off
REM BEML Production Line Monitoring System — PostgreSQL Offline Backup Script
setlocal
set PGUSER=postgres
set DB_NAME=beml_production
set BACKUP_DIR=%~dp0..\backups
if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value') do set datetime=%%I
set STAMP=%datetime:~0,8%_%datetime:~8,6%
set OUTFILE=%BACKUP_DIR%\beml_pg_backup_%STAMP%.sql

echo Creating PostgreSQL backup: %OUTFILE%
pg_dump -U %PGUSER% -F p -f "%OUTFILE%" %DB_NAME%

if %ERRORLEVEL% EQU 0 (
    echo Backup completed successfully: %OUTFILE%
) else (
    echo Backup failed. Verify pg_dump is on PATH and PostgreSQL is running.
)
pause
