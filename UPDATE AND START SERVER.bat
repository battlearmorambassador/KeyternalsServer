@echo off
cd /d "%~dp0"
if not exist config.json copy config-vanilla.json config.json >nul
call npm install --omit=optional
if errorlevel 1 pause & exit /b 1
call npm start
pause
