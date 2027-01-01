# GitHub Shipping Expert AI — Install and activate

## Project activation

The skill is stored in `.agents/skills/github-shipping-expert-ai/SKILL.md`, mirrored under `skills/github-shipping-expert-ai/SKILL.md`, and enabled in `skills/registry.json`. Project agents should read `AGENTS.md` and load this skill for GitHub, GitOps, CI/CD, troubleshooting, build and release requests.

## Artifact Hub registration

Requirements: Node.js 20+, reachable Artifact Hub API, and an owner/admin/editor account.

PowerShell:

```powershell
$env:ARTIFACT_HUB_URL = "http://127.0.0.1:3001"
$env:ARTIFACT_HUB_EMAIL = "admin@example.com"
$secure = Read-Host "Artifact Hub password" -AsSecureString
$env:ARTIFACT_HUB_PASSWORD = [System.Net.NetworkCredential]::new("", $secure).Password
node scripts/register-github-shipping-expert-ai.mjs
Remove-Item Env:ARTIFACT_HUB_PASSWORD
```

Bash:

```bash
export ARTIFACT_HUB_URL="http://127.0.0.1:3001"
export ARTIFACT_HUB_EMAIL="admin@example.com"
read -rsp "Artifact Hub password: " ARTIFACT_HUB_PASSWORD
export ARTIFACT_HUB_PASSWORD
printf '\\n'
node scripts/register-github-shipping-expert-ai.mjs
unset ARTIFACT_HUB_PASSWORD
```

The registration is idempotent and verifies the exact artifact is `active` and `is_enabled=true`. Credentials are never written to repository files or printed.

## Verify

- Confirm `skills/registry.json` contains slug `github-shipping-expert-ai` with `status=active` and `is_enabled=true`.
- After Artifact Hub registration, confirm `GET /api/artifacts?type=skill&q=github-shipping-expert-ai&limit=250` returns the exact active, enabled artifact.
- Actual execution still depends on the CGN runtime loading project skills and on authorized GitHub tools / provider workers being configured.

## Failure modes

- HTTP 401: verify the Artifact Hub account credentials.
- HTTP 403: use an authorized owner/admin/editor account.
- Connection refused / timeout: start Artifact Hub and verify its health endpoint.
- HTTP 409: installer re-reads the exact slug and updates it; inspect duplicate slugs if conflict persists.
- Missing artifact type `skill`: update Artifact Hub schema/API to support skill artifacts before registration.
- Skill listed but not applied: ensure the project runtime reads `AGENTS.md` and the registry path at startup.
