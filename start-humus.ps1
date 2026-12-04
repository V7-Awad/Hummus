param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location $root
$pgBin = Join-Path $root 'dist\postgres\pgsql\bin'
$pgData = Join-Path $root 'keys\postgres-data'
$logs = Join-Path $root 'keys'

function Test-HttpReady([string]$Url) {
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return $response.StatusCode -eq 200
    }
    catch [System.Net.WebException] {
        return $false
    }
}

function Wait-HttpReady([string]$Url, [System.Diagnostics.Process]$Process) {
    for ($attempt = 0; $attempt -lt 120; $attempt++) {
        if (Test-HttpReady $Url) { return }
        $Process.Refresh()
        if ($Process.HasExited) {
            throw "Humus startup process exited. See the logs in $logs."
        }
        Start-Sleep -Milliseconds 250
    }
    throw "Humus did not become ready at $Url. See the logs in $logs."
}

& "$pgBin\pg_ctl.exe" -D $pgData status *> $null
if ($LASTEXITCODE -ne 0) {
    & "$pgBin\pg_ctl.exe" -D $pgData -l "$logs\postgres.log" -o '-h 127.0.0.1 -p 15432' -w start
    if ($LASTEXITCODE -ne 0) { throw 'Could not start the local PostgreSQL database.' }
}

$env:HUMUS_CONFIG = Join-Path $root 'config.json'
$env:HUMUS_JWT_KEY_DIR = $logs
if (-not (Test-HttpReady 'http://127.0.0.1:8787/api/auth/status')) {
    $backend = Start-Process -FilePath "$root\dist\humus.exe" -WorkingDirectory $root -ArgumentList @('-addr', '127.0.0.1:8787', '-proxy', '127.0.0.1:8788', '-data', 'data') -RedirectStandardOutput "$logs\humus-backend.stdout.log" -RedirectStandardError "$logs\humus-backend.stderr.log" -PassThru
    Wait-HttpReady 'http://127.0.0.1:8787/api/auth/status' $backend
}

$env:NEXT_PUBLIC_MOCK = '0'
if (-not (Test-HttpReady 'http://127.0.0.1:3000/login')) {
    $frontend = Start-Process -FilePath $env:ComSpec -WorkingDirectory "$root\web" -ArgumentList @('/d', '/c', 'npm run dev -- --hostname 127.0.0.1 --port 3000') -RedirectStandardOutput "$logs\humus-frontend.stdout.log" -RedirectStandardError "$logs\humus-frontend.stderr.log" -PassThru
    Wait-HttpReady 'http://127.0.0.1:3000/login' $frontend
}

Write-Host 'Humus is ready at http://localhost:3000 (username: humus).'
if (-not $NoBrowser) { Start-Process 'http://localhost:3000' }
