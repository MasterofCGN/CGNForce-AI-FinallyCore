$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Desktop = Join-Path $Root "desktop-app"
$Output = Join-Path $Root "dist\desktop"
Set-Location $Root
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20+ is required." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm was not found." }
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw "Python 3.10+ is required to generate the branded app icon." }
python -m pip install --user --disable-pip-version-check Pillow==11.3.0
if ($LASTEXITCODE -ne 0) { throw "Pillow installation failed; cannot generate Windows app icon." }
python (Join-Path $PSScriptRoot "generate-brand-assets.py")
if ($LASTEXITCODE -ne 0) { throw "CGNForce neon-cat icon generation failed." }
$NodeMajor = [int]((node -p "process.versions.node.split('.')[0]"))
if ($NodeMajor -lt 20) { throw "Node.js 20+ is required; detected $NodeMajor." }
Write-Host "Installing the locked monorepo dependencies required by Electron Builder..."
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "Root workspace npm ci failed." }
Set-Location $Desktop
Write-Host "Installing Electron packaging dependencies..."
npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "Electron dependency installation failed." }
npm run dist
if ($LASTEXITCODE -ne 0) { throw "Electron Builder failed." }
$Installer = Get-ChildItem -Path $Output -Filter "*.exe" -File | Select-Object -First 1
if (-not $Installer) { throw "No EXE artifact was found in $Output." }
Write-Host "BUILD SUCCESS: $($Installer.FullName)"
