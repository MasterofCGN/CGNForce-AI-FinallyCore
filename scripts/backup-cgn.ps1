[CmdletBinding()]
param(
    [string]$Destination = (Join-Path (Get-Location) "backups"),
    [switch]$IncludeEnvironmentFile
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

if (-not (Test-Path ".env" -PathType Leaf)) { throw "Missing .env. Run scripts/install-windows.ps1 first." }
if (-not (Test-Path $Destination)) {
    New-Item -ItemType Directory -Path $Destination -Force | Out-Null
}
Invoke-Docker @("compose", "version")

$dbUser = Get-EnvValue "ARTIFACT_DB_USER" "cgn"
$dbName = Get-EnvValue "ARTIFACT_DB_NAME" "cgn_artifacts"
if ($dbUser -notmatch "^[A-Za-z0-9_-]+$" -or $dbName -notmatch "^[A-Za-z0-9_-]+$") {
    throw "Database user/name contains unsupported characters."
}

Invoke-Docker @("compose", "up", "-d", "artifact-db", "n8n")
$dbReady = $false
for ($attempt = 0; $attempt -lt 45; $attempt++) {
    & docker compose exec -T artifact-db pg_isready -U $dbUser -d $dbName | Out-Null
    if ($LASTEXITCODE -eq 0) { $dbReady = $true; break }
    Start-Sleep -Seconds 2
}
if (-not $dbReady) { throw "PostgreSQL did not become ready; inspect docker compose logs artifact-db." }

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss-fff"
$backupPath = Join-Path (Resolve-Path $Destination).Path $timestamp
New-Item -ItemType Directory -Path $backupPath -Force | Out-Null

$dbId = (& docker compose ps -q artifact-db).Trim()
$n8nId = (& docker compose ps -q n8n).Trim()
if (-not $dbId -or -not $n8nId) { throw "PostgreSQL or n8n container is not running." }

$inspectJson = (& docker inspect $n8nId) -join "`n"
if ($LASTEXITCODE -ne 0) { throw "Could not inspect n8n container." }
$inspect = $inspectJson | ConvertFrom-Json
$n8nMount = $inspect[0].Mounts | Where-Object { $_.Destination -eq "/home/node/.n8n" -and $_.Type -eq "volume" } | Select-Object -First 1
if (-not $n8nMount -or -not $n8nMount.Name) { throw "Could not identify the n8n persistent volume." }

$servicesToQuiesce = @(
    "artifact-hub",
    "cgn-ai-center",
    "cgnmeta-auto-bot",
    "cgnflow-auto-gen",
    "cgnreel-auto-bot",
    "feline-universe",
    "n8n"
)
$runningServices = @(& docker compose ps --services --filter status=running)
if ($LASTEXITCODE -ne 0) { throw "Could not enumerate running Compose services before backup." }
$quiescedServices = @($servicesToQuiesce | Where-Object { $_ -in $runningServices })
$containerDump = "/tmp/cgn-backup-$timestamp.dump"
$databaseDumpPath = Join-Path $backupPath "artifact-db.dump"
$n8nArchivePath = Join-Path $backupPath "n8n-data.tar.gz"

try {
    if ($quiescedServices.Count -gt 0) {
        Write-Host ("Quiescing application writers for a consistent snapshot: " + ($quiescedServices -join ", ")) -ForegroundColor Yellow
        Invoke-Docker (@("compose", "stop") + $quiescedServices)
    }

    Invoke-Docker @("compose", "exec", "-T", "artifact-db", "pg_dump", "-U", $dbUser, "-d", $dbName, "-Fc", "-f", $containerDump)
    Invoke-Docker @("cp", "${dbId}:$containerDump", $databaseDumpPath)
    Invoke-Docker @("compose", "exec", "-T", "artifact-db", "rm", "-f", $containerDump)

    Invoke-Docker @("run", "--rm", "-v", "$($n8nMount.Name):/data:ro", "-v", "$($backupPath):/backup", "alpine:3.20", "tar", "-czf", "/backup/n8n-data.tar.gz", "-C", "/data", ".")

    foreach ($filePath in @($databaseDumpPath, $n8nArchivePath)) {
        if (-not (Test-Path $filePath -PathType Leaf) -or (Get-Item $filePath).Length -le 0) {
            throw "Backup output is missing or empty: $filePath"
        }
    }
}
finally {
    if ($quiescedServices.Count -gt 0) {
        Write-Host ("Restarting services that were running before backup: " + ($quiescedServices -join ", ")) -ForegroundColor Yellow
        Invoke-Docker (@("compose", "start") + $quiescedServices)
    }
    & docker compose exec -T artifact-db rm -f $containerDump 2>$null | Out-Null
}

$appVersion = "unknown"
if (Test-Path "package.json" -PathType Leaf) {
    $appVersion = (Get-Content "package.json" -Raw | ConvertFrom-Json).version
}
$gitCommit = $null
try {
    $candidateCommit = (& git rev-parse HEAD 2>$null)
    if ($LASTEXITCODE -eq 0) { $gitCommit = ($candidateCommit -join "").Trim() }
} catch {
    $gitCommit = $null
}

$manifest = [ordered]@{
    product = "CGNForce AI FinallyCore"
    backup_id = [guid]::NewGuid().ToString("D")
    app_version = $appVersion
    git_commit = $gitCommit
    created_at_utc = (Get-Date).ToUniversalTime().ToString("o")
    database = $dbName
    database_user = $dbUser
    database_dump = "artifact-db.dump"
    n8n_archive = "n8n-data.tar.gz"
    n8n_volume = $n8nMount.Name
    n8n_stopped_for_snapshot = ($quiescedServices -contains "n8n")
    snapshot_consistency = "application-writers-stopped-during-postgresql-and-n8n-snapshots"
    quiesced_services = @($quiescedServices)
    database_sha256 = (Get-FileHash $databaseDumpPath -Algorithm SHA256).Hash
    n8n_sha256 = (Get-FileHash $n8nArchivePath -Algorithm SHA256).Hash
    environment_file_included = [bool]$IncludeEnvironmentFile
    note = "Keep this backup private. Provider secrets and .env are excluded unless explicitly requested. PostgreSQL and n8n are captured after application writers are stopped; Docker worker queue volumes and external Supabase data are not included."
}
$manifestPath = Join-Path $backupPath "manifest.json"
$manifestTempPath = Join-Path $backupPath "manifest.json.tmp"
$manifestJson = $manifest | ConvertTo-Json -Depth 5
Set-Content -LiteralPath $manifestTempPath -Value $manifestJson -Encoding UTF8
Move-Item -LiteralPath $manifestTempPath -Destination $manifestPath -Force
$verifiedManifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
if ($verifiedManifest.backup_id -ne $manifest.backup_id) { throw "Backup manifest could not be verified after writing." }
if ((Get-FileHash $databaseDumpPath -Algorithm SHA256).Hash -ne $verifiedManifest.database_sha256) { throw "PostgreSQL backup checksum verification failed." }
if ((Get-FileHash $n8nArchivePath -Algorithm SHA256).Hash -ne $verifiedManifest.n8n_sha256) { throw "n8n backup checksum verification failed." }

if ($IncludeEnvironmentFile) {
    Copy-Item ".env" (Join-Path $backupPath ".env.private") -Force
    Write-Warning "A private environment file was included. Restrict access to this backup directory."
}

Write-Host "Backup completed: $backupPath" -ForegroundColor Green
Write-Host "Files: artifact-db.dump, n8n-data.tar.gz, manifest.json"
