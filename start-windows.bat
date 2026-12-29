@echo off
title NFL Stat
cd /d "%~dp0"
if not exist "launch.py" goto unzip
py -3 -c "import sys" >nul 2>nul
if not errorlevel 1 goto withpy
python -c "import sys" >nul 2>nul
if not errorlevel 1 goto withpython
echo.
echo Python is required.
echo 1. Download Python: https://www.python.org/downloads/
echo 2. During setup, tick "Add python.exe to PATH"
echo 3. Start start-windows.bat again
start "" "https://www.python.org/downloads/"
goto end
:unzip
echo.
echo Extract the zip file first.
goto end
:withpy
py -3 launch.py %*
goto end
:withpython
python launch.py %*
:end
echo.
pause
