# Register Chief Analyst Engineer in Artifact Hub

The Skill definition is stored at `skills/chief-analyst-engineer/SKILL.md`. The manifest declares an enabled, active `agent` artifact. This installer registers or updates that artifact idempotently through the existing Artifact Hub API.

## Requirements

- Node.js 20+
- Artifact Hub reachable at `ARTIFACT_HUB_URL` (default: `http://127.0.0.1:3001`)
- An Artifact Hub account with owner, admin, or editor role

## Run

PowerShell:

```powershell
$env:ARTIFACT_HUB_URL = "http://127.0.0.1:3001"
$env:ARTIFACT_HUB_EMAIL = "admin@example.com"
$env:ARTIFACT_HUB_PASSWORD = "<your-admin-password>"
node scripts/register-chief-analyst-engineer.mjs
```

Bash:

```bash
export ARTIFACT_HUB_URL="http://127.0.0.1:3001"
export ARTIFACT_HUB_EMAIL="admin@example.com"
export ARTIFACT_HUB_PASSWORD="<your-admin-password>"
node scripts/register-chief-analyst-engineer.mjs
```

The script logs in, searches for the exact agent slug, and creates or updates the artifact with `status=active` and `is_enabled=true`. It never prints the access token or password. The operation is safe to rerun.

## Verify

1. Check `GET /api/artifacts?type=agent&q=chief-analyst-engineer` using an authorized Bearer token.
2. Confirm the returned artifact has `slug=chief-analyst-engineer`, `status=active`, and `is_enabled=true`.
3. Confirm it appears in `GET /api/n8n/catalog`.
4. Verify a real provider/worker is registered and eligible in CGN AI Center before claiming model execution. Artifact Hub catalog activation alone does not provision a model, worker, provider credential, or runtime route.

## Failure modes

- `401`: verify the account credentials and that the account is active.
- `403`: use an owner/admin/editor account.
- `ECONNREFUSED` or timeout: start Artifact Hub and verify its health endpoint.
- `409`: the script re-queries by exact slug and updates the existing record; if it still fails, inspect duplicate slugs manually.
- Missing `is_enabled` database column: update Artifact Hub to a revision with the `is_enabled` schema migration before running this script.
