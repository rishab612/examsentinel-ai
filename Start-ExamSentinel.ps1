[CmdletBinding()]
param([switch]$Rebuild,[switch]$Check)
$ErrorActionPreference="Stop"
Push-Location -LiteralPath $PSScriptRoot
try {
    $python=Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
    if (-not (Test-Path -LiteralPath $python)) {
        & py -3.12 -m venv .venv
        if ($LASTEXITCODE -ne 0) {throw 'Install Python 3.12 with the Python launcher.'}
        $Rebuild=$true
    }
    if ($Rebuild -or -not (Test-Path -LiteralPath 'web/dist/index.html')) {
        & $python -m pip install -r backend/lock.txt
        if ($LASTEXITCODE -ne 0) {throw 'Python dependency installation failed.'}
        Push-Location -LiteralPath web
        try {
            & npm.cmd ci --no-fund
            if ($LASTEXITCODE -ne 0) {throw 'npm ci failed.'}
            & npm.cmd run build
            if ($LASTEXITCODE -ne 0) {throw 'Web build failed.'}
        } finally {Pop-Location}
    }
    if ($Check) {
        & $python -m pytest backend/tests -q
        if ($LASTEXITCODE -ne 0) {throw 'Backend tests failed.'}
        Push-Location -LiteralPath web
        try {
            & npm.cmd run e2e
            if ($LASTEXITCODE -ne 0) {throw 'Browser tests failed.'}
        } finally {Pop-Location}
        return
    }
    Write-Host 'Open http://localhost:8000 in Chrome. Press Ctrl+C here to stop.'
    & $python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
} finally { Pop-Location }
