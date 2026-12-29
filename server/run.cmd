@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node 18+ required but not found. Install it from https://nodejs.org/. & pause & exit /b 1)
node -e "process.exit(parseInt(process.versions.node,10)>=18?0:1)" >nul 2>nul || (echo Node 18 or newer is required. Update Node from https://nodejs.org/. & pause & exit /b 1)
set UPD_HAD=0
set UPD_FAIL=0
if exist server.js.new set UPD_HAD=1
if exist run.cmd.new set UPD_HAD=1
if exist server.js.new (
  move /y server.js.new server.js >nul
  if errorlevel 1 set UPD_FAIL=1
)
if exist run.cmd.new (
  move /y run.cmd.new run.cmd >nul
  if errorlevel 1 (set UPD_FAIL=1) else (call "%~f0" & exit /b 0)
)
if "%UPD_HAD%"=="1" (
  if "%UPD_FAIL%"=="1" (
    echo Server update failed to apply. Close the old server window and run again.
    pause
  ) else (
    echo Updated server to staged version.
  )
)
if exist run.cmd.new echo Restart once more to finish the launcher update.
node server.js
pause
