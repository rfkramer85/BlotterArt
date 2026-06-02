@echo off
REM Quick build script for Blotter Art Studio
REM Run this from a Windows command prompt with Node.js installed

echo.
echo === Blotter Art Studio - Windows Build ===
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js is not installed or not in PATH.
    echo Download from https://nodejs.org/
    pause
    exit /b 1
)

echo [1/3] Installing dependencies (this takes 2-3 minutes the first time)...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: npm install failed.
    pause
    exit /b 1
)

echo.
echo [2/3] Building Windows installer + portable...
call npm run dist
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: build failed.
    pause
    exit /b 1
)

echo.
echo [3/3] Done. Output:
dir /b dist\*.exe

echo.
echo You can find your .exe files in the 'dist' folder.
echo The portable .exe runs anywhere with no install.
pause
