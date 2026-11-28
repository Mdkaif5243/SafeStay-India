# SafeStay India — 1-Click Local Full-Stack Launcher (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " SafeStay India — Starting Local 4-Tier Stack       " -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan

# Quick check for MongoDB on 127.0.0.1:27017
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $tcp.Connect("127.0.0.1", 27017)
    $tcp.Close()
    Write-Host "[OK] Local MongoDB detected on 127.0.0.1:27017" -ForegroundColor Green
} catch {
    Write-Warning "Local MongoDB (127.0.0.1:27017) is not responding. Start mongod service before seeding/running backend."
}

# 1. Hardhat Local EVM Node
Write-Host "[1/4] Launching Hardhat Local EVM Node (port 8545)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\contracts'; Write-Host 'Starting Hardhat EVM Node...' -ForegroundColor Cyan; npx hardhat node"

Write-Host "Waiting for Hardhat RPC (127.0.0.1:8545) to come online..." -ForegroundColor DarkGray
$ready = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    try {
        $rpc = New-Object System.Net.Sockets.TcpClient
        $rpc.Connect("127.0.0.1", 8545)
        $rpc.Close()
        $ready = $true
        break
    } catch {}
}

if ($ready) {
    Write-Host "[1b] Deploying SafeStayRegistry.sol to localhost..." -ForegroundColor Yellow
    Push-Location "$Root\contracts"
    npx hardhat run scripts/deploy.js --network localhost
    Pop-Location
} else {
    Write-Warning "Hardhat RPC did not open in 20s. Run 'npx hardhat run scripts/deploy.js --network localhost' manually in contracts/."
}

# 2. Python FastAPI AI Engine
Write-Host "[2/4] Launching Python FastAPI AI Engine (port 8000)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\ai-engine'; Write-Host 'Starting AI Anomaly Engine...' -ForegroundColor Cyan; .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"

# 3. Node.js Backend (Seed + Start)
Write-Host "[3/4] Launching Node.js Backend + Socket.IO (port 5000)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\backend'; Write-Host 'Seeding MongoDB & starting Backend...' -ForegroundColor Cyan; node seed.js; npm start"

# 4. React Vite Frontend
Write-Host "[4/4] Launching React + Vite Frontend (port 5173)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\frontend'; Write-Host 'Starting Frontend...' -ForegroundColor Cyan; npm run dev"

Write-Host ""
Write-Host "All 4 services launched!" -ForegroundColor Green
Write-Host "Open Frontend: http://localhost:5173" -ForegroundColor Cyan
Write-Host "Backend API:   http://127.0.0.1:5000/api/v1/health" -ForegroundColor DarkCyan
Write-Host "AI Engine:     http://127.0.0.1:8000/health" -ForegroundColor DarkCyan
