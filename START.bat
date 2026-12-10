@echo off
findstr /C:"edition" "%~dp0EDITION.json" | findstr /C:"demo" >nul 2>&1
if not errorlevel 1 (
    title Demo ActaCert
    echo.
    echo   Demo ActaCert v6.0.27
    echo   SOI 1 Demonstration App
    echo.
) else (
    title ActaCert
    echo.
    echo   ActaCert v6.0.27
    echo   Certification Document Generation Engine
    echo.
)

cd /d "%~dp007_Web_Service"

where node >nul 2>&1
if %errorlevel% neq 0 (
    echo   Node.js is not installed.
    echo   Download it from https://nodejs.org
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do echo   Node.js %%i

rem Python 3 with openpyxl saves configuration workbooks and imports requirements (builds work without it).
python -c "import openpyxl" >nul 2>&1
if %errorlevel% neq 0 (
    echo.
    echo   ! Python 3 with openpyxl was not found. Builds work, but saving the configuration
    echo     and importing requirements will fail until you install them:
    echo       Python 3 from https://www.python.org ^(tick "Add python.exe to PATH"^), then:
    echo       python -m pip install openpyxl==3.1.5
    echo     Details: INSTALL.txt in this folder.
    echo.
) else (
    for /f "tokens=*" %%i in ('python -c "import openpyxl;print(openpyxl.__version__)"') do echo   Python with openpyxl %%i
)

if not exist "node_modules" (
    echo.
    echo   First run - installing dependencies...
    npm install --production
    echo.
)

echo.
echo   Starting server...
echo   Open your browser to: http://localhost:3000
echo.
echo   Press Ctrl+C to stop the server.
echo.

start "" http://localhost:3000
node server.js
pause
