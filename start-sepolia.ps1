# SafeStay India - 1-Click Sepolia Live Stack Launcher
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " SafeStay India - Live Ethereum Sepolia Stack       " -ForegroundColor Cyan
Write-Host " Contract: 0x0f48D66169aBcD84D9E14189D1AD954437601B03" -ForegroundColor Green
Write-Host "====================================================" -ForegroundColor Cyan
try { $tcp = New-Object System.Net.Sockets.TcpClient; $tcp.Connect("127.0.0.1", 27017); $tcp.Close(); Write-Host "[OK] Local MongoDB detected on 127.0.0.1:27017" -ForegroundColor Green } catch { Write-Warning "Local MongoDB (127.0.0.1:27017) is not responding. Start mongod first." }
Write-Host "[1/3] Launching Python FastAPI AI Engine (port 8000)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\ai-engine'; .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"
Write-Host "[2/3] Launching Node.js Backend on Sepolia (port 5000)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\backend'; node seed.js; npm start"
Write-Host "[3/3] Launching React + Vite Frontend (port 5173)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\frontend'; npm run dev"
Write-Host "All 3 services launched on Ethereum Sepolia!" -ForegroundColor Green
Write-Host "Open Frontend: http://localhost:5173" -ForegroundColor Cyan