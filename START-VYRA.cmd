@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS, then run START-VYRA again.
 pause
 exit /b 1
)
if not exist node_modules\@electric-sql\pglite\package.json (
 call npm.cmd ci --offline --no-audit --no-fund --ignore-scripts
 if errorlevel 1 exit /b 1
)
if not exist .env copy /y .env.example .env >nul
echo Open the local address printed below in your browser.
call npm.cmd run dev
