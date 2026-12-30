@echo off
setlocal
rem Never promote pending files from older versions.
node "%~dp0server.js"
if errorlevel 1 (
  if not defined CI pause
  exit /b 1
)
exit /b 0
