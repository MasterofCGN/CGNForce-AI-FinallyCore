[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$BackupDirectory,
    [string]$SafetyBackupDestination = (Join-Path (Get-Location) "backups/pre-restore"),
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
    throw "Restore overwrites current PostgreSQL and n8n data. Re-run with -ConfirmOverwrite only after reviewing the backup and safety-backup destination."
}
if (-not (Test-Path ".env" -PathType Leaf)) { throw "Missing .env. Restore the matching private environment file before continuing." }
if (-not (Test-Path $BackupDirectory -PathType Container)) { throw "Backup directory does not exist: $BackupDirectory" }

$backupPath = (Resolve-Path $BackupDirectory).Path
$manifestPath = Join-Path $backupPath "manifest.json"
$dbDump = Join-Path $backupPath "artifact-db.dump"
$n8nArchive = Join-Path $backupPath "n8n-data.tar.gz"
foreach ($path in @($manifestPath, $dbDump, $n8nArchive)) {
    if (-not (Test-Path $path -PathType Leaf)) { throw "Required backup file is missing: $path" }
    if ((Get-Item $path).Length -le 0) { throw "Required backup file is empty: $path" }
}

try {
    $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
} catch {
    throw "Backup manifest is not valid JSON: $($_.Exception.Message)"
}
if ($manifest.product -ne "CGNForce AI FinallyCore") { throw "Backup manifest belongs to a different product." }
if ([string]$manifest.backup_id -notmatch "^[0-9a-fA-F-]{36}$") { throw "Backup manifest has an invalid backup ID." }
if ($manifest.database_dump -ne "artifact-db.dump" -or $manifest.n8n_archive -ne "n8n-data.tar.gz") {
    throw "Backup manifest file contract does not match this restore script."
}
if ($manifest.database_sha256 -notmatch "^[A-Fa-f0-9]{64}$" -or $manifest.n8n_sha256 -notmatch "^[A-Fa-f0-9]{64}$") {
    throw "Backup manifest must contain valid SHA-256 checksums for both data archives."
}
if ((Get-FileHash $dbDump -Algorithm SHA256).Hash -ne $manifest.database_sha256) { throw "PostgreSQL backup checksum mismatch." }
if ((Get-FileHash $n8nArchive -Algorithm SHA256).Hash -ne $manifest.n8n_sha256) { throw "n8n backup checksum mismatch." }

$dbUser = Get-EnvValue "ARTIFACT_DB_USER" "cgn"
$dbName = Get-EnvValue "ARTIFACT_DB_NAME" "cgn_artifacts"
if ($dbUser -notmatch "^[A-Za-z0-9_-]+$" -or $dbName -notmatch "^[A-Za-z0-9_-]+$") {
    throw "Database user/name contains unsupported characters."
}
if ($manifest.database -ne $dbName) {
    throw "Backup database '$($manifest.database)' does not match configured target '$dbName'. Refusing cross-database restore."
}

Invoke-Docker @("compose", "version")
$archiveHelper = Join-Path $PSScriptRoot "restore-n8n-archive.py"
if (-not (Test-Path $archiveHelper -PathType Leaf)) { throw "Safe n8n archive restore helper is missing: $archiveHelper" }
$helperMount = (Resolve-Path $archiveHelper).Path
Invoke-Docker @("run", "--rm", "-v", "$($backupPath):/backup:ro", "-v", "$($helperMount):/restore.py:ro", "python:3.12-alpine", "python", "/restore.py", "--validate-only", "/backup/n8n-data.tar.gz")

Invoke-Docker @("compose", "up", "-d", "artifact-db", "n8n")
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

$containerDump = "/tmp/cgn-restore-$($manifest.backup_id).dump"
Invoke-Docker @("cp", $dbDump, "${dbId}:$containerDump")
& docker compose exec -T artifact-db pg_restore --list $containerDump | Out-Null
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL dump failed pg_restore archive preflight." }

$backupScript = Join-Path $PSScriptRoot "backup-cgn.ps1"
if (-not (Test-Path $backupScript -PathType Leaf)) { throw "Safety backup script is missing: $backupScript" }
Write-Host "Creating a fresh safety backup before overwriting current data..." -ForegroundColor Yellow
& $backupScript -Destination $SafetyBackupDestination
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "Pre-restore safety backup failed." }

Write-Warning "Stopping application services before restore."
Invoke-Docker @("compose", "stop", "artifact-hub", "cgn-ai-center", "cgnmeta-auto-bot", "cgnflow-auto-gen", "cgnreel-auto-bot", "feline-universe", "n8n")
Invoke-Docker @("compose", "exec", "-T", "artifact-db", "pg_restore", "-U", $dbUser, "-d", $dbName, "--clean", "--if-exists", "--no-owner", "--exit-on-error", $containerDump)
Invoke-Docker @("compose", "exec", "-T", "artifact-db", "rm", "-f", $containerDump)

$n8nUid = (& docker exec $n8nId id -u).Trim()
$n8nGid = (& docker exec $n8nId id -g).Trim()
if ($LASTEXITCODE -ne 0 -or $n8nUid -notmatch "^\\d+$" -or $n8nGid -notmatch "^\\d+$") {
    throw "Could not determine the n8n container runtime UID/GID for restored file ownership."
}
$helperMount = (Resolve-Path $archiveHelper).Path
Invoke-Docker @("run", "--rm", "-v", "$($n8nMount.Name):/data", "-v", "$($backupPath):/backup:ro", "-v", "$($helperMount):/restore.py:ro", "python:3.12-alpine", "python", "/restore.py", "--owner", $n8nUid, $n8nGid, "/backup/n8n-data.tar.gz", "/data")
$n8nDataCheck = & docker run --rm -v "$($n8nMount.Name):/data:ro" alpine:3.20 sh -lc "find /data -mindepth 1 -maxdepth 1 -print -quit"
if ($LASTEXITCODE -ne 0 -or -not $n8nDataCheck) { throw "Restored n8n volume is empty or unreadable." }

$schemaSql = "SELECT (to_regclass('public.users') IS NOT NULL AND to_regclass('public.ai_agents') IS NOT NULL AND to_regclass('public.ai_agent_runs') IS NOT NULL AND to_regclass('public.baemoo_conversations') IS NOT NULL AND to_regclass('public.baemoo_messages') IS NOT NULL)"
$schemaCheck = (& docker compose exec -T artifact-db psql -U $dbUser -d $dbName -tAc $schemaSql) -join ""
if ($LASTEXITCODE -ne 0 -or $schemaCheck.Trim() -ne "t") {
    throw "Restored PostgreSQL schema is missing required Artifact Hub or BaeMoo tables."
}

Invoke-Docker @("compose", "up", "-d", "artifact-hub", "cgn-ai-center", "cgnmeta-auto-bot", "cgnflow-auto-gen", "cgnreel-auto-bot", "feline-universe", "n8n")

$centerPort = Get-EnvValue "CGN_AI_CENTER_PORT" "3000"
$checks = @(
    "http://127.0.0.1:3001/api/health",
    "http://127.0.0.1:$centerPort/health/live",
    "http://127.0.0.1:5678/healthz"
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

Write-Host "Restore completed. PostgreSQL schema, n8n data and service health checks passed." -ForegroundColor Green
Write-Host "Safety backup retained at: $SafetyBackupDestination"
