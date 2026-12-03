@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  winget install --id OpenJS.NodeJS.LTS --exact --source winget --accept-package-agreements --accept-source-agreements
  if errorlevel 1 goto failed
  set "PATH=%ProgramFiles%\nodejs;%PATH%"
)
node.exe "install.cjs"
if errorlevel 1 goto failed
pause
exit /b 0
:failed
echo Setup did not finish. See the message above and README.md.
pause
exit /b 1

