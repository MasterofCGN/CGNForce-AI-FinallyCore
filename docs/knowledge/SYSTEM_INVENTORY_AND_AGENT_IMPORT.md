# CGN Ecosystem System Inventory and Agent Import Status
Updated: 2026-12-29
Repository: MasterofCGN/CGNForce-AI-FinallyCore
Branch inspected: cgn/fullsystem-hardening

## Executive finding
The repository contains source for the core API, Artifact Hub, a control-panel UI, and three named worker adapters. It does not establish that all modules are deployed, connected to external AI/media/affiliate providers, or production-operational. This inventory separates repository presence from runtime readiness.

## Application inventory

| System | Repository path | Evidence in current branch | Honest status |
|---|---|---|---|
| CGN AI Center | apps/cgn-ai-center | Fastify API, Supabase client, health/projects/jobs/artifacts routes, signed callback, n8n dispatch configuration | API source present; provider/model gateway and live Supabase runtime require separate verification |
| Artifact Hub | apps/artifact-hub | Express API/UI, PostgreSQL, login/RBAC, artifact CRUD, version snapshots, activity log, n8n catalog/dispatch | Source present; current DB schema has artifacts.status/version but no is_enabled field |
| CGNMeta | workers/cgnmeta-auto-bot | TypeScript worker wrapper delegates to worker-runtime and expects syncAffiliateFeed callback | Adapter scaffold only; no built-in Shopee API integration/feed implementation confirmed |
| CGNReel | workers/cgnreel-auto-bot | TypeScript worker wrapper expects createAndPublishReel callback | Adapter scaffold only; no video generation/render/publishing provider implementation confirmed |
| Feline Universe | workers/feline-universe | TypeScript worker wrapper expects generateConsistentCast callback | Adapter scaffold only; no image/video/audio provider or full production pipeline confirmed |
| Monitor / Overview | apps/control-panel | Static HTML/CSS/JS dashboard, overview, module map, projects, job monitor, artifact vault, API connection modal; polling refresh every 5 seconds | UI source present; requires live API/auth and deployment |
| Command Deck | Project baseline port 3002 | Project-chat architecture identifies Command Deck at port 3002; control-panel source is present | Docker Compose inspected does not define a control-panel/Command Deck service; port 3002 deployment not confirmed |
| Workflow automation | workflows/n8n | starter workflows and docs describe import/configuration | Import, credentials, activation and public callback are not confirmed |

## Verified integration boundaries
- AI Center requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CGN_WEBHOOK_SECRET, N8N_WEBHOOK_URL and N8N_WEBHOOK_SECRET.
- AI Center uses Supabase server-side credentials and exposes health, project, job, artifact and signed callback paths.
- Artifact Hub requires PostgreSQL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD and N8N_WEBHOOK_SECRET. Its API has authenticated artifact CRUD and version history.
- The current Artifact Hub artifacts schema has name, slug, type, description, JSONB content, tags, status, version, owner_id and timestamps. The API accepts artifact types agent, skill, prompt, workflow, model, tool, knowledge, template, output and shared. It does not currently implement is_enabled in the inspected schema/API.
- Control Panel reads API health and authenticated projects/jobs/artifacts. It uses a browser session token; do not paste a Supabase service-role key or provider secret into the browser.
- docker-compose.yml currently defines artifact-db, artifact-hub, cgn-ai-center and n8n. It does not define CGNMeta, CGNReel, Feline Universe worker services or the control-panel/Command Deck service.
- The worker templates are wrappers around packages/worker-runtime. Each expects an injected provider/business callback; wrappers do not themselves implement external provider operations.

## Agent definitions imported from supplied documents
The following role/skill files are version-controlled under docs/agents:
- mirin-chief-of-staff.md — executive intake, P0/P1/P2 triage, coordination and consolidated reporting.
- fullbuild-promax-agent.md — production systems architecture, full-stack delivery, design system and release discipline.
- chief-analyst-engineer.md — evidence-led analysis, strategy, engineering and verification.
- ai-team-lean.md — single-assistant five-role checklist; not five model calls or five autonomous agents.
- README_TH.md — import instructions and limitations.

These files are prepared for Artifact Hub registration and use by a compatible agent runtime. Git commit alone does not register them in Artifact Hub or install them as ChatGPT custom skills. Artifact Hub runtime registration still requires an authenticated owner/admin action or a dedicated import endpoint.

## Recommended P0/P1 implementation sequence
1. Align Artifact Hub schema/API with the project contract by adding is_enabled, manifest validation, semantic version fields and guarded enable/disable operations.
2. Add an authenticated bulk import endpoint or idempotent seed/import command for docs/agents definitions; create initial version snapshots and keep all newly imported agents disabled until smoke-tested.
3. Connect AI Center to provider adapters (OpenAI/Gemini/Anthropic/DeepSeek or compatible providers) using server-side secret storage, model allowlists, timeouts, quota and audit logging.
4. Deploy the control-panel/Command Deck service on port 3002 and verify its live health/auth/job/worker/agent telemetry.
5. Implement actual CGNMeta provider integration only with approved official API access; implement CGNReel and Feline Universe generation/render/publish adapters with configured providers and durable job state.
6. Add worker registration/heartbeat, availability view, bounded retries, dead-letter handling and watchdog; verify callbacks end-to-end.
7. Add a true system overview endpoint that aggregates service health, workers, agent enablement, queue depth, success/failure rates, retries, provider quota/cost and recent audit events.

## Acceptance criteria
- Agent manifests can be imported repeatedly without duplicate records.
- Disabled agents cannot receive dispatch.
- Enabling an agent requires compatible runtime and passing health/smoke checks.
- Each worker reports idle/busy/offline/disabled heartbeat and only enabled idle workers are dispatched.
- Dashboard shows live API, DB, n8n, worker, agent and queue status from APIs, not hardcoded UI labels.
- Every external provider call has timeout, retry policy, usage/cost logging, secret isolation and auditable outcome.
