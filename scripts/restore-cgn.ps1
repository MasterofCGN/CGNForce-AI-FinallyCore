[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$BackupDirectory,
    [switch]$ConfirmOverwrite
)

$ErrorActionPreference = "Stop"

function Invoke-Docker {
    param([Parameter(Mandatory = $true)][string[]]$Arguments)
    & docker @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Docker command failed (exit $LASTEXITCODE): docker $($Arguments -join ' ')"
    }
}

function Get-EnvValue {
    param([string]$Key, [string]$Default)
    $line = Get-Content ".env" | Where-Object { $_ -match ("^" + [regex]::Escape($Key) + "=") } | Select-Object -Last 1
    if (-not $line) { return $Default }
    return $line.Substring($Key.Length + 1).Trim().Trim('"').Trim("'")
}

if (-not $ConfirmOverwrite) {
    throw "Restore overwrites current PostgreSQL and n8n data. Re-run with -ConfirmOverwrite only after taking a fresh backup."
}
if (-not (Test-Path ".env")) { throw "Missing .env. Restore the matching private environment file before continuing." }
$backupPath = (Resolve-Path $BackupDirectory).Path
$manifestPath = Join-Path $backupPath "manifest.json"
$dbDump = Join-Path $backupPath "artifact-db.dump"
$n8nArchive = Join-Path $backupPath "n8n-data.tar.gz"
foreach ($path in @($manifestPath, $dbDump, $n8nArchive)) {
    if (-not (Test-Path $path -PathType Leaf)) { throw "Required backup file is missing: $path" }
}
$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
if ($manifest.product -ne "CGNForce AI FinallyCore") { throw "Backup manifest belongs to a different product." }
if ($manifest.database_sha256 -and (Get-FileHash $dbDump -Algorithm SHA256).Hash -ne $manifest.database_sha256) { throw "PostgreSQL backup checksum mismatch." }
if ($manifest.n8n_sha256 -and (Get-FileHash $n8nArchive -Algorithm SHA256).Hash -ne $manifest.n8n_sha256) { throw "n8n backup checksum mismatch." }

Invoke-Docker @("compose", "up", "-d", "artifact-db", "n8n")
$dbUser = Get-EnvValue "ARTIFACT_DB_USER" "cgn"
$dbName = Get-EnvValue "ARTIFACT_DB_NAME" "cgn_artifacts"
if ($dbUser -notmatch "^[A-Za-z0-9_-]+$" -or $dbName -notmatch "^[A-Za-z0-9_-]+$") {
    throw "Database user/name contains unsupported characters."
}
$dbReady = $false
for ($attempt = 0; $attempt -lt 45; $attempt++) {
    & docker compose exec -T artifact-db pg_isready -U $dbUser -d $dbName | Out-Null
    if ($LASTEXITCODE -eq 0) { $dbReady = $true; break }
    Start-Sleep -Seconds 2
}
if (-not $dbReady) { throw "PostgreSQL did not become ready; inspect docker compose logs artifact-db." }

$dbId = (& docker compose ps -q artifact-db).Trim()
$n8nId = (& docker compose ps -q n8n).Trim()
if (-not $dbId -or -not $n8nId) { throw "PostgreSQL or n8n container is not running." }
$inspectJson = (& docker inspect $n8nId) -join "`n"
if ($LASTEXITCODE -ne 0) { throw "Could not inspect n8n container." }
$inspect = $inspectJson | ConvertFrom-Json
$n8nMount = $inspect[0].Mounts | Where-Object { $_.Destination -eq "/home/node/.n8n" -and $_.Type -eq "volume" } | Select-Object -First 1
if (-not $n8nMount -or -not $n8nMount.Name) { throw "Could not identify the n8n persistent volume." }

Write-Warning "Stopping application services before restore."
Invoke-Docker @("compose", "stop", "artifact-hub", "cgn-ai-center", "n8n")
$containerDump = "/tmp/cgn-restore.dump"
Invoke-Docker @("cp", $dbDump, "${dbId}:$containerDump")
Invoke-Docker @("compose", "exec", "-T", "artifact-db", "pg_restore", "-U", $dbUser, "-d", $dbName, "--clean", "--if-exists", "--no-owner", "--exit-on-error", $containerDump)
Invoke-Docker @("compose", "exec", "-T", "artifact-db", "rm", "-f", $containerDump)

Invoke-Docker @("run", "--rm", "-v", "$($n8nMount.Name):/data", "-v", "$($backupPath):/backup", "alpine:3.20", "sh", "-lc", "find /data -mindepth 1 -delete && tar -xzf /backup/n8n-data.tar.gz -C /data")
Invoke-Docker @("compose", "up", "-d", "artifact-hub", "cgn-ai-center", "n8n")

$centerPort = Get-EnvValue "CGN_AI_CENTER_PORT" "3000"
$checks = @(
    "http://127.0.0.1:3001/api/health",
    "http://127.0.0.1:$centerPort/health/live"
)
foreach ($url in $checks) {
    $ready = $false
    for ($attempt = 0; $attempt -lt 45; $attempt++) {
        try {
            $response = Invoke-RestMethod -Uri $url -TimeoutSec 5
            if ($response) { $ready = $true; break }
        } catch {
            Start-Sleep -Seconds 2
        }
    }
    if (-not $ready) { throw "Restored service did not become healthy: $url. Inspect docker compose logs." }
}

Write-Host "Restore completed and service health checks passed." -ForegroundColor Green
