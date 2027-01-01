[CmdletBinding()]
param([switch]$Force,[switch]$SkipDocker)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$EnvPath = Join-Path $Root ".env"
$ExamplePath = Join-Path $Root ".env.example"
if (-not (Test-Path $ExamplePath)) { throw "Missing .env.example at repository root." }
if ((Test-Path $EnvPath) -and -not $Force) { throw ".env already exists. Back it up first; use -Force only to replace it." }
function New-Secret([int]$Bytes = 48) {
  $buffer = New-Object byte[] $Bytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($buffer) } finally { $rng.Dispose() }
  [Convert]::ToBase64String($buffer).TrimEnd("=").Replace("+","-").Replace("/","_")
}
function Read-Required([string]$Prompt) {
  do { $value = (Read-Host $Prompt).Trim() } while ([string]::IsNullOrWhiteSpace($value))
  $value
}
function Read-Secret([string]$Prompt,[bool]$Required = $false) {
  $secure = Read-Host $Prompt -AsSecureString
  if ($secure.Length -eq 0 -and $Required) { throw "$Prompt is required." }
  if ($secure.Length -eq 0) { return "" }
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function Escape-Env([string]$Value) { '"' + $Value.Replace('\','\\').Replace('"','\"') + '"' }
function Set-EnvValue([string]$Text,[string]$Name,[string]$Value) {
  $line = "(?m)^" + [regex]::Escape($Name) + "=.*$"
  $replacement = $Name + "=" + (Escape-Env $Value)
  if ([regex]::IsMatch($Text,$line)) { return [regex]::Replace($Text,$line,[System.Text.RegularExpressions.MatchEvaluator]{ param($m) $replacement }) }
  $Text.TrimEnd() + [Environment]::NewLine + $replacement + [Environment]::NewLine
}
Write-Host "CGNForce Central First-Run Setup" -ForegroundColor Cyan
Write-Host "Configure the central server once. APK and EXE will only need server URL and user login."
$supabaseUrl = Read-Required "Supabase Project URL (https://...supabase.co)"
if ($supabaseUrl -notmatch '^https://[A-Za-z0-9.-]+$') { throw "Supabase URL must be an HTTPS origin without a path." }
$supabaseKey = Read-Secret "Supabase service_role key (hidden)" $true
$adminEmail = Read-Required "Initial Artifact Hub owner email"
if ($adminEmail -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') { throw "Owner email is invalid." }
$adminPassword = Read-Secret "Initial Artifact Hub owner password (hidden)" $true
if ($adminPassword.Length -lt 12) { throw "Owner password must be at least 12 characters." }
$n8nUser = Read-Required "n8n admin username"
$n8nPassword = Read-Secret "n8n admin password (hidden)" $true
$providerBase = Read-Host "AI Provider Base URL (optional)"
$providerKey = Read-Secret "AI Provider API key (optional, hidden)" $false
$providerModel = Read-Host "AI Provider model ID (optional)"
$imageBase = Read-Host "Image API Base URL (optional)"
$imageKey = Read-Secret "Image API key (optional, hidden)" $false
$imageModel = Read-Host "Image model ID (optional)"
$affiliateBase = Read-Host "CGNMeta official partner API base URL (optional)"
$affiliateKey = Read-Secret "CGNMeta partner API token (optional, hidden)" $false
$publicOrigin = Read-Host "Public HTTPS API origin (optional, e.g. https://api.example.com)"
if ($publicOrigin -and $publicOrigin -notmatch '^https://[^/\s]+$') { throw "Public origin must be an HTTPS origin without a path." }
$lines = Get-Content $ExamplePath -Raw
$values = [ordered]@{
 "SUPABASE_URL"=$supabaseUrl; "SUPABASE_SERVICE_ROLE_KEY"=$supabaseKey
 "CGN_WEBHOOK_SECRET"=(New-Secret); "ARTIFACT_DB_PASSWORD"=(New-Secret)
 "ARTIFACT_JWT_SECRET"=(New-Secret); "ARTIFACT_ADMIN_EMAIL"=$adminEmail
 "ARTIFACT_ADMIN_PASSWORD"=$adminPassword; "CGN_INTERNAL_AUTH_SECRET"=(New-Secret)
 "N8N_WEBHOOK_SECRET"=(New-Secret); "N8N_ENCRYPTION_KEY"=(New-Secret)
 "N8N_BASIC_AUTH_USER"=$n8nUser; "N8N_BASIC_AUTH_PASSWORD"=$n8nPassword; "N8N_WEBHOOK_URL"="http://n8n:5678/webhook/cgn-job"
 "AI_PROVIDER_BASE_URL"=$providerBase; "AI_PROVIDER_API_KEY"=$providerKey; "AI_PROVIDER_MODEL"=$providerModel
 "CGN_IMAGE_BASE_URL"=$imageBase; "CGN_IMAGE_API_KEY"=$imageKey; "CGN_IMAGE_MODEL"=$imageModel
 "CGNMETA_API_BASE_URL"=$affiliateBase; "CGNMETA_API_TOKEN"=$affiliateKey
 "CGN_WORKER_SIGNATURE"=(New-Secret)
 "CGN_COMMAND_DECK_URL"=$(if ($publicOrigin) { $publicOrigin + "/" } else { "http://localhost:3000/" })
 "CORS_ORIGIN"=$(if ($publicOrigin) { $publicOrigin + ",https://localhost,capacitor://localhost,http://localhost" } else { "https://localhost,capacitor://localhost,http://localhost" })
 "AI_AGENT_WORKER_ENABLED"="false"; "AI_PROVIDER_DATA_APPROVED"="false"
}
foreach ($entry in $values.GetEnumerator()) { $lines = Set-EnvValue $lines $entry.Key ([string]$entry.Value) }
$lines = $lines.Replace('N8N_WEBHOOK_URL="http://localhost:5678/webhook/cgn-job"','N8N_WEBHOOK_URL="http://n8n:5678/webhook/cgn-job"')
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($EnvPath,$lines,$utf8)
Write-Host "Created .env. Secrets were generated locally and are not printed." -ForegroundColor Green
Write-Host "AI inference is disabled and data approval is false by default." -ForegroundColor Yellow
Write-Host "Protect .env. Never commit it or paste its contents into chat."
if (-not $SkipDocker) {
 Push-Location $Root
 try {
  docker compose config --quiet
  if ($LASTEXITCODE -ne 0) { throw "Docker Compose validation failed." }
  docker compose up -d --build
  if ($LASTEXITCODE -ne 0) { throw "Docker startup failed. Inspect docker compose ps and docker compose logs." }
  docker compose ps
 } finally { Pop-Location }
}
if ($publicOrigin) { Write-Host "Client setup: Settings & Connections -> API Base URL = $publicOrigin; then sign in using a Supabase user access token." }
else { Write-Host "After HTTPS reverse proxy is configured, enter its HTTPS API origin in Settings & Connections on each client." }
Write-Host "Import workflows/n8n/cgn-job-loop.json and configure/activate n8n credentials before enabling automation."
