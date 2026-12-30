# Mirin — Chief of Staff: Installation

## Requirements

- Node.js 20 or newer.
- Reachable CGN Artifact Hub API (default: http://127.0.0.1:3001).
- Artifact Hub account with owner, admin, or editor role.
- Artifact Hub schema migration containing artifacts.is_enabled.

## Register or update

PowerShell (enter the password securely when prompted):

    $env:ARTIFACT_HUB_URL = "http://127.0.0.1:3001"
    $env:ARTIFACT_HUB_EMAIL = "admin@example.com"
    $secure = Read-Host -AsSecureString
    $env:ARTIFACT_HUB_PASSWORD = [System.Net.NetworkCredential]::new("", $secure).Password
    node scripts/register-mirin-chief-of-staff.mjs
    Remove-Item Env:ARTIFACT_HUB_PASSWORD

Bash:

    export ARTIFACT_HUB_URL="http://127.0.0.1:3001"
    export ARTIFACT_HUB_EMAIL="admin@example.com"
    read -rsp "Artifact Hub password: " ARTIFACT_HUB_PASSWORD
    export ARTIFACT_HUB_PASSWORD
    printf '\n'
    node scripts/register-mirin-chief-of-staff.mjs
    unset ARTIFACT_HUB_PASSWORD

The idempotent installer reads the manifest and skill instructions, authenticates, and creates or updates the exact slug. Requests time out after 10 seconds. A duplicate-slug race is handled by re-reading and updating the existing artifact.

## Verify

With a valid bearer token, request:

    GET /api/artifacts?type=agent&q=mirin-chief-of-staff&limit=250
    GET /api/n8n/catalog

Confirm the exact slug is present with status=active and is_enabled=true.

## Runtime boundary

Catalog registration does not prove live AI execution. Multi-agent dispatch requires configured CGN AI Center provider/worker adapters and eligible specialist workers. Persistent background or cross-chat execution must not be claimed unless implemented and verified.

## Failure modes

| Symptom | Likely cause | Resolution |
|---|---|---|
| Missing environment variable | Credentials not passed to process | Set required variables securely |
| HTTP 401 | Invalid credentials | Verify account credentials and retry |
| HTTP 403 | Insufficient role | Use an owner/admin/editor account |
| Connection refused | Artifact Hub unavailable | Start service and verify /api/health |
| Timeout | Service/network not responding | Inspect service/database health and retry |
| HTTP 409 | Concurrent duplicate registration | Installer re-reads and updates; retry if needed |
| is_enabled storage issue | Migration missing | Apply Artifact Hub schema migration |
| Listed but not executing | No eligible AI Center worker | Configure provider, worker registry, and dispatch contract |

## Security

The installer does not print passwords or bearer tokens. Use least-privilege credentials and never commit secrets.
