# Integrate project skills into CGNForce AI FinallyCore

The source of truth for these three skills is this repository. They are available to repository-aware coding agents from `.agents/skills` and can be registered as versioned Artifact Hub `skill` artifacts using `scripts/register-project-skills.mjs`.

## Included skills

| Skill | Responsibility | Trigger |
|---|---|---|
| Mirin Chief of Staff | Intake, P0/P1/P2 triage, peer-specialist dispatch, task tracking and one consolidated report | Mirin, มิริน, /mirin, เลขา, Chief of Staff |
| Chief Analyst Engineer | Evidence-based research, strategy, architecture, coding, automation and audit | วิเคราะห์เชิงลึก, วางกลยุทธ์, ออกแบบระบบ, เขียนโค้ด, ทำ automation |
| Fullbuild Promax Agent | Complete production system architecture/build, design system, tests, CI and APK/EXE packaging | Fullbuild, /fullbuild, production app, APK, EXE |

## Repository layout

```text
.agents/skills/
  mirin-chief-of-staff/SKILL.md
  chief-analyst-engineer/SKILL.md
  fullbuild-promax-agent/SKILL.md
skills/registry.json
scripts/register-project-skills.mjs
AGENTS.md
```

## Register into Artifact Hub

Requirements: Node.js 20+, reachable Artifact Hub and an owner/admin/editor account.

Validate local skill files without credentials:

```bash
node scripts/register-project-skills.mjs --dry-run
```

Then register/update the three artifacts (PowerShell):

```powershell
$env:ARTIFACT_HUB_URL = "http://127.0.0.1:3001"
$env:ARTIFACT_HUB_EMAIL = "<artifact-hub-admin-email>"
$env:ARTIFACT_HUB_PASSWORD = "<artifact-hub-admin-password>"
node scripts/register-project-skills.mjs
```

Bash:

```bash
export ARTIFACT_HUB_URL="http://127.0.0.1:3001"
export ARTIFACT_HUB_EMAIL="<artifact-hub-admin-email>"
export ARTIFACT_HUB_PASSWORD="<artifact-hub-admin-password>"
node scripts/register-project-skills.mjs
```

The installer is idempotent by exact slug, updates existing skill artifacts, performs a runtime-profile preflight before writing, uses a 10-second request timeout and never prints credentials or access tokens. It does not enable agent profiles or start a model worker.

## Runtime boundary

- Artifact Hub stores and discovers skill definitions.
- CGN AI Center and the enabled worker/provider route are responsible for real model invocation.
- These definitions are capabilities/instructions, not three separately provisioned model instances.
- Do not mark a skill as executed unless the runtime produces a run record and result.
- Do not enable provider data transfer until the data owner approves provider handling for the data classification.
- Do not give Mirin privileged actions merely because it coordinates work. Use peer routing and existing RBAC.
- The three project roles are also present in the executable `AGENT_CATALOG` and PostgreSQL `ai_agents` registry. The complete workforce now contains 19 profiles: 16 core discipline specialists plus Mirin, Chief Analyst Engineer and Fullbuild Promax. All 19 runtime profiles are seeded disabled by default; a skill artifact being active/enabled means the instruction is discoverable, not that model inference is enabled.

## Verification

1. `node scripts/register-project-skills.mjs --dry-run` reports exactly three valid slugs.
2. Registration reports created/updated for all three.
3. Query `GET /api/artifacts?type=skill` and verify each slug has `status=active` and `is_enabled=true`; separately query `GET /api/agents/:slug` and confirm the runtime profile exists and remains disabled until approved activation.
4. Submit a low-risk request and verify an actual provider invocation, worker run, result and audit event before claiming runtime availability.
5. Test missing credentials, Artifact Hub 401/403, timeout, duplicate slug conflict and provider quota errors.
