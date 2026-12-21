@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm are required. Install them from https://nodejs.org and run this launcher again.
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm are required. Install them from https://nodejs.org and run this launcher again.
  exit /b 1
)
if not exist node_modules (
  call npm install
)
for /f %%P in ('node scripts\free-port.mjs 5173') do set PORT=%%P
if "%PORT%"=="" (
  echo No free local port found near 5173.
  exit /b 1
)
echo Starting CEO-Zero at http://127.0.0.1:%PORT%
start "" http://127.0.0.1:%PORT%
call npm run dev -- --host 127.0.0.1 --port %PORT% --strictPort
