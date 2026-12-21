@echo off
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm are required. Install them from https://nodejs.org and run this launcher again.
  exit /b 1
)
if not exist node_modules (
  call npm install
)
echo Starting CEO-Zero at http://127.0.0.1:5173
call npm run dev
