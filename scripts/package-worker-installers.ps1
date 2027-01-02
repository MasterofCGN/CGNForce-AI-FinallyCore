[CmdletBinding()]
param([string]$OutputDirectory = (Join-Path $PSScriptRoot "..\dist\worker-installers"), [string]$NodeExe = (Get-Command node.exe -ErrorAction Stop).Source)
$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$workers = @(@{Slug="cgnmeta-auto-bot";Display="CGNMeta";Port=8311;Workspace="workers/cgnmeta-auto-bot"},@{Slug="cgnreel-auto-bot";Display="CGNReel";Port=8312;Workspace="workers/cgnreel-auto-bot"},@{Slug="feline-universe";Display="FelineUniverse";Port=8313;Workspace="workers/feline-universe"})
if (-not (Test-Path $NodeExe)) { throw "Node.exe not found" }
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
foreach ($worker in $workers) {
  $stage = Join-Path $OutputDirectory ("stage-" + $worker.Slug)
  if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
  foreach ($relative in @("packages/shared-types","packages/worker-runtime",$worker.Workspace)) {
    $source = Join-Path $repoRoot $relative
    if (-not (Test-Path (Join-Path $source "dist"))) { throw "Missing build output: $relative/dist" }
    $target = Join-Path $stage $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
    Copy-Item $source $target -Recurse -Force
    Remove-Item (Join-Path $target "src") -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item (Join-Path $target "tsconfig.json") -Force -ErrorAction SilentlyContinue
  }
  Copy-Item $NodeExe (Join-Path $stage "node.exe") -Force
  if ($worker.Slug -eq "cgnreel-auto-bot" -or $worker.Slug -eq "feline-universe") {
    $ffmpeg = (Get-Command ffmpeg.exe -ErrorAction Stop).Source
    New-Item -ItemType Directory -Force -Path (Join-Path $stage "tools") | Out-Null
    Copy-Item $ffmpeg (Join-Path $stage "tools\ffmpeg.exe") -Force
  }
  @{name="cgn-worker-bundle";private=$true;type="module";workspaces=@("packages/shared-types","packages/worker-runtime",$worker.Workspace)} | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $stage "package.json") -Encoding utf8
  Push-Location $stage
  try { npm install --omit=dev --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw "npm production install failed: $($worker.Display)" } } finally { Pop-Location }
  $envText = "PORT=$($worker.Port)`nCGN_WORKER_SIGNATURE=REPLACE_WITH_RANDOM_SECRET_AT_LEAST_24_CHARACTERS`nCGN_WEBHOOK_SECRET=REPLACE_WITH_DIFFERENT_RANDOM_SECRET_AT_LEAST_24_CHARACTERS`nCGN_CALLBACK_URL=https://YOUR-CGN-AI-CENTER/api/v1/webhooks/job-callback`nCGN_SUPABASE_URL=https://YOUR-PROJECT.supabase.co`nCGN_SUPABASE_SERVICE_ROLE_KEY=REPLACE_WITH_SUPABASE_SERVICE_ROLE_KEY`nWORKER_DATA_DIR=./data/queue`nCGN_WORKER_POLL_MS=1000`n"
  if ($worker.Slug -eq "cgnmeta-auto-bot") { $envText += "CGNMETA_API_BASE_URL=https://YOUR-CGNMETA-API`nCGNMETA_API_TOKEN=REPLACE_WITH_PROVIDER_TOKEN`n" }
  if ($worker.Slug -eq "cgnreel-auto-bot") { $envText += "CGNREEL_PUBLISH_URL=https://YOUR-PUBLISH-ADAPTER/submit`nCGNREEL_PUBLISH_TOKEN=REPLACE_WITH_PROVIDER_TOKEN`n" }
  if ($worker.Slug -eq "cgnmeta-auto-bot" -or $worker.Slug -eq "cgnreel-auto-bot" -or $worker.Slug -eq "feline-universe") { $envText += "AI_PROVIDER_BASE_URL=https://YOUR-OPENAI-COMPATIBLE-ENDPOINT/v1`nAI_PROVIDER_API_KEY=REPLACE_WITH_AI_PROVIDER_KEY`nAI_PROVIDER_MODEL=YOUR_TEXT_MODEL`nCGN_WORKER_PROVIDER_TIMEOUT_MS=120000`n" }\n  if ($worker.Slug -eq "feline-universe") { $envText += "CGN_IMAGE_BASE_URL=https://YOUR-OPENAI-COMPATIBLE-ENDPOINT/v1`nCGN_IMAGE_API_KEY=REPLACE_WITH_IMAGE_PROVIDER_KEY`nCGN_IMAGE_MODEL=YOUR_IMAGE_MODEL`nCGN_IMAGE_SIZE=1024x1536`n" }\n  if ($worker.Slug -eq "cgnreel-auto-bot" -or $worker.Slug -eq "feline-universe") { $envText += "WORKER_MEDIA_DIR=./data/media`n" }
  Set-Content (Join-Path $stage ".env.example") $envText -Encoding utf8
  $start = @'
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$envFile = Join-Path $root ".env"
if (-not (Test-Path $envFile)) { Write-Host "Copy .env.example to .env and add real credentials."; exit 2 }
Get-Content $envFile | ForEach-Object { $line=$_.Trim(); if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) { $p=$line -split "=",2; [Environment]::SetEnvironmentVariable($p[0].Trim(),$p[1].Trim().Trim('"'),"Process") } }
$port=[int]$env:PORT; if (-not $port) { throw "PORT missing in .env" }
$ffmpeg = Join-Path $root "tools\ffmpeg.exe"
if (Test-Path $ffmpeg) { $env:FFMPEG_PATH = $ffmpeg }
$server=Join-Path $root "__WORKER_PATH__\dist\server.js"
Set-Location $root
& (Join-Path $root "node.exe") $server
exit $LASTEXITCODE
'@
  Set-Content (Join-Path $stage "Start-Worker.ps1") ($start.Replace("__WORKER_PATH__",$worker.Workspace)) -Encoding utf8
  Set-Content (Join-Path $stage "README.txt") "$($worker.Display) Worker`n`nCopy .env.example to .env and fill in real credentials. Run Start-Worker.ps1. Health: http://127.0.0.1:$($worker.Port)/health. Stop with Ctrl+C. Credentials are not bundled." -Encoding utf8
  $iss = @"
#define AppName "$($worker.Display) Worker"
[Setup]
AppId={{D40D5E51-6ACD-47D2-99B4-$(switch ($worker.Slug) { "cgnmeta-auto-bot" {"A1000001"} "cgnreel-auto-bot" {"A1000002"} "feline-universe" {"A1000003"} })}}
AppName={#AppName}
AppVersion=0.1.0
DefaultDirName={autopf}\CGNForce\$($worker.Slug)
DefaultGroupName=CGNForce\{#AppName}
OutputDir="$OutputDirectory"
OutputBaseFilename=$($worker.Display)-Setup-x64
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=admin
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
[Files]
Source: "$stage\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
[Icons]
Name: "{group}\Start $($worker.Display)"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\Start-Worker.ps1"""
Name: "{group}\$($worker.Display) README"; Filename: "{app}\README.txt"
[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""Copy-Item -LiteralPath '{app}\.env.example' -Destination '{app}\.env' -ErrorAction SilentlyContinue"""; Flags: postinstall runhidden
"@
  $issPath=Join-Path $OutputDirectory ($worker.Slug+".iss"); Set-Content $issPath $iss -Encoding utf8
  $iscc=(Get-Command ISCC.exe -ErrorAction Stop).Source; & $iscc $issPath; if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed for $($worker.Display)" }
}
Get-ChildItem $OutputDirectory -Filter "*-Setup-x64.exe" | Get-FileHash -Algorithm SHA256 | Format-Table