@echo off
setlocal
title GuildExport - Create roster CSV
where node.exe >nul 2>&1
if errorlevel 1 (
    echo Node.js is required to convert the roster to CSV.
    pause
    exit /b 1
)
node.exe "%~dp0export.cjs"
if errorlevel 1 (
    pause
    exit /b 1
)
start "" "%~dp0Exports"
echo Check the capture time above against the time shown in game.
pause
