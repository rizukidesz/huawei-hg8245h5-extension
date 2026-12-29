@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node 18+ required but not found. Install it from https://nodejs.org/. & pause & exit /b 1)
node -e "process.exit(parseInt(process.versions.node,10)>=18?0:1)" >nul 2>nul || (echo Node 18 or newer is required. Update Node from https://nodejs.org/. & pause & exit /b 1)
node server.js
pause
