@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS, then run START-VYRA again.
 pause
 exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a===24||(a===22&&b>=16)?0:1)"
if errorlevel 1 (
 echo Use Node.js 24 LTS or 22.16+ within Node 22.
 pause
 exit /b 1
)
if not exist node_modules\pg\package.json goto install
if exist node_modules\@electric-sql\pglite\package.json goto ready
:install
call npm.cmd ci --offline --no-audit --no-fund --ignore-scripts
if errorlevel 1 exit /b 1
:ready
if not exist .env copy /y env.example .env >nul
echo Open the local address printed below in your browser.
call npm.cmd run dev
