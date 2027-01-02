[CmdletBinding()]
param(
    [Parameter()]
    [ValidateNotNullOrEmpty()]
    [string]$EnvFile = ".env",
    [Parameter()]
    [switch]$ProbeProvider,
    [Parameter()]
    [switch]$EnableWorker,
    [Parameter()]
    [switch]$ConfirmWorkerActivation
)
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Read-DotEnv {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Environment file not found: $Path" }
    $values = @{}
    foreach ($line in Get-Content -LiteralPath $Path) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
        if ($trimmed -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') { continue }
        $name = $Matches[1]
        $value = $Matches[2].Trim()
        if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        $values[$name] = $value
    }
    return $values
}

function Set-DotEnvValue {
    param([string]$Path, [string]$Name, [string]$Value)
    $lines = [System.Collections.Generic.List[string]]::new()
    foreach ($line in Get-Content -LiteralPath $Path) { $lines.Add($line) }
    $pattern = '^\s*' + [regex]::Escape($Name) + '\s*='
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match $pattern) { $lines[$i] = "$Name=$Value"; $found = $true }
    }
    if (-not $found) { $lines.Add("$Name=$Value") }
    $encoding = [System.Text.UTF8Encoding]::new($false)
    [System.IO.File]::WriteAllLines((Resolve-Path -LiteralPath $Path).Path, $lines, $encoding)
}

$resolvedEnv = (Resolve-Path -LiteralPath $EnvFile).Path
if ($EnableWorker -and -not $ConfirmWorkerActivation) { throw "Worker activation changes a persistent setting. Re-run with -ConfirmWorkerActivation only after provider, data-use and owner approvals are verified." }
$config = Read-DotEnv -Path $resolvedEnv
$required = @("AI_PROVIDER_BASE_URL", "AI_PROVIDER_API_KEY", "AI_PROVIDER_MODEL")
$missing = @($required | Where-Object { -not $config.ContainsKey($_) -or [string]::IsNullOrWhiteSpace([string]$config[$_]) })
if ($missing.Count -gt 0) { throw ("Missing AI provider settings: " + ($missing -join ", ") + ". Secret values are never printed.") }

$baseUri = $null
if (-not [Uri]::TryCreate([string]$config["AI_PROVIDER_BASE_URL"], [UriKind]::Absolute, [ref]$baseUri)) { throw "AI_PROVIDER_BASE_URL must be an absolute URL." }
if ($baseUri.Scheme -ne "https") { throw "AI provider endpoint must use HTTPS." }
if ($baseUri.UserInfo -or $baseUri.Query -or $baseUri.Fragment) { throw "AI_PROVIDER_BASE_URL must not contain credentials, query parameters or fragments." }
if ([string]$config["AI_PROVIDER_API_KEY"] -match '^(CHANGE_ME|REPLACE_)' -or ([string]$config["AI_PROVIDER_API_KEY"]).Length -lt 20) { throw "AI_PROVIDER_API_KEY is still a placeholder or is too short." }
if ([string]$config["AI_PROVIDER_MODEL"] -match '^(CHANGE_ME|REPLACE_)') { throw "AI_PROVIDER_MODEL is still a placeholder." }
if ([string]$config["AI_PROVIDER_DATA_APPROVED"] -ne "true") { throw "AI_PROVIDER_DATA_APPROVED must be true only after the data owner approves provider data handling." }

$dailyLimit = 50
if ($config.ContainsKey("AI_AGENT_DAILY_RUN_LIMIT")) {
    if (-not [int]::TryParse([string]$config["AI_AGENT_DAILY_RUN_LIMIT"], [ref]$dailyLimit) -or $dailyLimit -lt 1 -or $dailyLimit -gt 500) { throw "AI_AGENT_DAILY_RUN_LIMIT must be an integer from 1 to 500." }
}
$timeoutMs = 90000
if ($config.ContainsKey("AI_AGENT_TIMEOUT_MS")) {
    if (-not [int]::TryParse([string]$config["AI_AGENT_TIMEOUT_MS"], [ref]$timeoutMs) -or $timeoutMs -lt 10000 -or $timeoutMs -gt 180000) { throw "AI_AGENT_TIMEOUT_MS must be an integer from 10000 to 180000." }
}
Write-Host "AI runtime configuration: valid (provider credentials redacted)." -ForegroundColor Green
Write-Host "Configured model: $($config["AI_PROVIDER_MODEL"])"
Write-Host "Daily run limit: $dailyLimit"

if ($ProbeProvider -or $EnableWorker) {
    $endpoint = $baseUri.AbsoluteUri.TrimEnd("/") + "/chat/completions"
    $body = @{
        model = [string]$config["AI_PROVIDER_MODEL"]
        temperature = 0
        max_tokens = 16
        messages = @(
            @{ role = "system"; content = "Return a short readiness confirmation." },
            @{ role = "user"; content = "Reply with READY." }
        )
    } | ConvertTo-Json -Depth 8 -Compress
    try {
        $response = Invoke-RestMethod -Method Post -Uri $endpoint -Headers @{ Authorization = "Bearer $($config["AI_PROVIDER_API_KEY"])" } -ContentType "application/json" -Body $body -TimeoutSec ([Math]::Ceiling($timeoutMs / 1000))
    }
    catch {
        $status = "unavailable"
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = [string][int]$_.Exception.Response.StatusCode }
        throw "AI provider probe failed (HTTP $status or network/timeout error). Verify model eligibility, token scope and provider quota. Response body and credentials are intentionally suppressed."
    }
    $content = $null
    if ($response.choices -and $response.choices.Count -gt 0) { $content = [string]$response.choices[0].message.content }
    if ([string]::IsNullOrWhiteSpace($content)) { throw "AI provider responded but did not return a non-empty chat completion." }
    Write-Host "AI provider inference probe: passed." -ForegroundColor Green
}

if ($EnableWorker) {
    $backup = "$resolvedEnv.ai-activation-$(Get-Date -Format 'yyyyMMdd-HHmmss').bak"
    Copy-Item -LiteralPath $resolvedEnv -Destination $backup
    Set-DotEnvValue -Path $resolvedEnv -Name "AI_AGENT_WORKER_ENABLED" -Value "true"
    Write-Host "AI_AGENT_WORKER_ENABLED set to true. Backup created: $backup" -ForegroundColor Green
    Write-Host "Apply the setting by restarting Artifact Hub: docker compose up -d --no-deps --force-recreate artifact-hub"
    Write-Host "Enable one low-risk specialist in Artifact Hub and verify /api/workforce/status and a completed test run before enabling more."
}
elseif (-not $ProbeProvider) {
    Write-Host "No provider request was sent. Run with -ProbeProvider to test real inference."
}
