# BookSync: start API (required for Import / reader). Then run the desktop app separately: npm run dev
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location (Join-Path $root "apps\backend")

Write-Host "Starting BookSync API at http://127.0.0.1:8000 — keep this window open." -ForegroundColor Green
Write-Host "In another terminal: cd apps\desktop && npm run dev" -ForegroundColor DarkGray

& ".\.venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
