# Prereq check + run instructions. Run from project root.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$backendPath = Join-Path $root "apps\backend"
$desktopPath = Join-Path $root "apps\desktop"

if (-not (Test-Path (Join-Path $backendPath ".venv"))) {
    Write-Host "Missing backend venv. Run: cd apps\backend; python -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements.txt" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path (Join-Path $desktopPath "node_modules"))) {
    Write-Host "Missing frontend deps. Run: cd apps\desktop; npm install" -ForegroundColor Red
    exit 1
}

Write-Host "Ready. Run in two terminals:" -ForegroundColor Green
Write-Host "  Terminal 1: cd apps\backend; .\.venv\Scripts\Activate.ps1; uvicorn app.main:app --reload"
Write-Host "  Terminal 2: cd apps\desktop; npm run dev"
