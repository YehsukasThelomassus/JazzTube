@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || goto extract
if not exist "install.cjs" goto extract
if not exist "companion\host.cjs" goto extract
if not exist "companion\artcnn.glsl" goto extract
echo JazzTube - optional local processor for Firefox
echo Setup uses WinGet only for missing Node.js, yt-dlp and FFmpeg.
echo Run as your normal Windows user. No separate aria2 install is needed.
set "NoDefaultCurrentDirectoryInExePath=1"
call :findnode
if defined JT_NODE goto ready
if defined JT_OLD goto old
where.exe winget.exe >nul 2>nul || goto nowinget
echo Installing Node.js LTS. Follow any package prompts.
winget.exe install --id OpenJS.NodeJS.LTS --exact --source winget
set "JT_RESULT=%ERRORLEVEL%"
call :findnode
if defined JT_NODE goto ready
echo Node.js is unavailable after WinGet returned %JT_RESULT%.
echo Install Node.js LTS from https://nodejs.org/ and reopen this installer.
goto failed
:findnode
set "JT_NODE="
set "JT_OLD="
for %%F in (node.exe) do if not "%%~$PATH:F"=="" call :probe "%%~$PATH:F"
if not defined JT_NODE if exist "%ProgramFiles%\nodejs\node.exe" call :probe "%ProgramFiles%\nodejs\node.exe"
exit /b
:probe
"%~1" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (set "JT_OLD=1") else set "JT_NODE=%~1"
exit /b
:ready
"%JT_NODE%" "%~dp0install.cjs"
if errorlevel 1 goto failed
popd
pause
exit /b 0
:extract
echo Choose Extract All on the JazzTube ZIP. Run this file inside the extracted folder.
goto failed
:old
echo Update Node.js to version 22 or newer from https://nodejs.org/ and reopen setup.
goto failed
:nowinget
echo WinGet is unavailable. Install or update App Installer from Microsoft Store,
echo or install Node.js LTS, yt-dlp and FFmpeg manually using README.md.
:failed
echo Setup stopped. Keep this window open or copy the error above for support.
pause
exit /b 1
