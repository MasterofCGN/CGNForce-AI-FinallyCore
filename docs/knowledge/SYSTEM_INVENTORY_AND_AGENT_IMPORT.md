# CGN Ecosystem System Inventory and Agent Import Status
Updated: 2026-12-30
Repository: MasterofCGN/CGNForce-AI-FinallyCore
Canonical branch: main
This inventory is a source-level status report; runtime/provider readiness must be verified separately.

## Executive finding
The repository now contains the modular API, Artifact Hub workforce runtime, Command Deck, BaeMoo authenticated chat, desktop/mobile packaging and n8n starter workflows. It does not establish that external AI/media/affiliate providers are configured or that the domain workers are deployed. This inventory separates implemented source, configured integrations and verified runtime behavior.

## Application inventory

| System | Repository path | Evidence in current branch | Honest status |
|---|---|---|---|
| CGN AI Center | apps/cgn-ai-center | Fastify API, Supabase client, health/projects/jobs/artifacts routes, signed callback, n8n dispatch configuration | API source present; provider/model gateway and live Supabase runtime require separate verification |
| Artifact Hub | apps/artifact-hub | Express API, PostgreSQL, login/RBAC, artifact CRUD/version snapshots, activity log, is_enabled controls, 19-agent registry, durable AI queue, retries/DLQ, BaeMoo conversation storage | Core API/runtime implemented; live inference remains gated by server provider credentials, data approval and administrator activation |
| CGNMeta | workers/cgnmeta-auto-bot | TypeScript worker wrapper delegates to worker-runtime and expects syncAffiliateFeed callback | Adapter scaffold only; no built-in Shopee API integration/feed implementation confirmed |
| CGNReel | workers/cgnreel-auto-bot | TypeScript worker wrapper expects createAndPublishReel callback | Adapter scaffold only; no video generation/render/publishing provider implementation confirmed |
| Feline Universe | workers/feline-universe | TypeScript worker wrapper expects generateConsistentCast callback | Adapter scaffold only; no image/video/audio provider or full production pipeline confirmed |
| Command Deck / Monitor | apps/control-panel | Responsive dashboard, module map, projects, jobs, artifact vault, AI Workforce, Settings & Connections, live runtime status, token-safe API connection | UI source present and packaged; live service data requires API/auth and deployment |
| BaeMoo AI | apps/baemoo-ai | Authenticated chat, PostgreSQL conversation history, runtime gate, session token and user-scoped API bridge | Chat path implemented; actual inference requires provider credentials, data approval and worker enablement |
| Command Deck | Project baseline port 3002 | Project-chat architecture identifies Command Deck at port 3002; control-panel source is present | Docker Compose inspected does not define a control-panel/Command Deck service; port 3002 deployment not confirmed |
| Workflow automation | workflows/n8n + apps/artifact-hub/n8n | cgn-job loop, operations workflows, artifact intake; compose URLs aligned to webhook paths | Workflow JSON is present but remains inactive until imported, worker endpoint/signature configured and callback tested |

## Verified integration boundaries
- AI Center requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CGN_WEBHOOK_SECRET, N8N_WEBHOOK_URL and N8N_WEBHOOK_SECRET.
- AI Center uses Supabase server-side credentials and exposes health, project, job, artifact and signed callback paths.
- Artifact Hub requires PostgreSQL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD and N8N_WEBHOOK_SECRET. Its API has authenticated artifact CRUD and version history.
- Artifact Hub artifacts include is_enabled, version snapshots and role-gated controls. The AI Workforce registry and durable queue are separate from the generic artifact catalog.
- Command Deck reads authenticated projects/jobs/artifacts and AI Workforce status. Access tokens are session-scoped; provider secrets and Supabase service-role keys remain server-side. Settings & Connections displays live worker/provider/data-approval gates.
- docker-compose.yml defines artifact-db, artifact-hub, cgn-ai-center and n8n. Service ports bind to loopback by default. It does not yet deploy CGNMeta, CGNReel, Feline Universe or a MultiPhone service as independent containers.
- The worker templates are wrappers around packages/worker-runtime. They provide job/callback contracts but still require real provider/business callbacks and hosting. They do not prove Shopee publishing, video generation or device automation is operational.

## Agent definitions imported from supplied documents
The following role/skill files are version-controlled under docs/agents:
- mirin-chief-of-staff.md — executive intake, P0/P1/P2 triage, coordination and consolidated reporting.
- fullbuild-promax-agent.md — production systems architecture, full-stack delivery, design system and release discipline.
- chief-analyst-engineer.md — evidence-led analysis, strategy, engineering and verification.
- ai-team-lean.md — single-assistant five-role checklist; not five model calls or five autonomous agents.
- README_TH.md — import instructions and limitations.

These files are prepared for Artifact Hub registration and use by a compatible agent runtime. Git commit alone does not register them in Artifact Hub or install them as ChatGPT custom skills. Artifact Hub runtime registration still requires an authenticated owner/admin action or a dedicated import endpoint.

## Remaining P0/P1 implementation sequence
1. Complete live provider verification with the operator's Cloudflare/API credentials, model allowlist, data approval and one low-risk BaeMoo + AI Workforce inference run.
2. Import and configure n8n workflows, set CGN_WORKER_WEBHOOK_URL and CGN_WORKER_SIGNATURE, then prove a signed job callback end-to-end.
3. Implement and deploy real CGNMeta official affiliate API, CGNFlow/CGNReel media generation/rendering and Feline Universe provider adapters only after the relevant accounts, permissions and credentials are supplied.
4. Implemented Artifact Hub AI worker process heartbeat, stale-worker detection, live queue counts and Command Deck liveness telemetry. Remaining: multi-instance worker capacity planning, domain-worker registration/heartbeat, watchdog alert delivery and retry/dead-letter operator actions.
5. Extend system overview telemetry with provider quota/cost and recent audit events; current workforce endpoint reports agent counts, worker liveness, queue state and 24-hour run/token usage (provider cost is not estimated without an authoritative pricing contract).
6. Add backup/restore automation and a tested recovery drill for PostgreSQL and n8n volumes.
7. Add vector-store ingestion/retrieval, permission-scoped tool runtime and human review/approval UI as separate security-reviewed releases.

## Acceptance criteria
- Agent manifests can be imported repeatedly without duplicate records.
- Disabled agents cannot receive dispatch.
- Enabling an agent requires compatible runtime and passing health/smoke checks.
- Each worker reports idle/busy/offline/disabled heartbeat and only enabled idle workers are dispatched.
- Dashboard shows live API, DB, n8n, worker, agent and queue status from APIs, not hardcoded UI labels.
- Every external provider call has timeout, retry policy, usage/cost logging, secret isolation and auditable outcome.

## Follow-up verification — 2027-01-02

### Source-level updates
- Artifact Hub Workforce now accepts bounded priority 0–100, persists it on parent and specialist runs, includes it in the idempotency request hash, and claims eligible specialist runs in priority-descending order with PostgreSQL `FOR UPDATE SKIP LOCKED`.
- Existing Artifact Hub databases receive additive priority columns defaulted to 50 and a priority-aware queue index.
- Control Panel exposes Low / Normal / High / Critical priority selection and displays high-priority backlog count and highest queued priority.
- Priority telemetry and source-contract tests were added. These are source changes; they are not a substitute for a successful CI run or a live queue exercise.

### Live Supabase snapshot
Read-only inspection of project `izegvdqxufqcovvazgks` found:
- Four registered domain workers (CGNFlow, CGNMeta, CGNReel and Feline Universe) are disabled, have no webhook URL and have no heartbeat timestamp.
- The Supabase project registry contains 9 projects; generic jobs contains 1 row; artifacts, schedules, audit logs and worker-job executions contain 0 rows.
- RLS is enabled on the inspected public tables. The `pg_policies` query returned no public policies. This means direct anon/authenticated table access is denied by default; server-side service-role access is the intended integration boundary unless reviewed policies are deliberately introduced. Do not disable RLS to make the UI appear connected.

### Outstanding release blockers (not marked PASS)
1. Configure and verify a real AI provider, approve the applicable data-processing path, and run a low-risk inference test.
2. Deploy and heartbeat the domain workers with real webhook endpoints before enabling them.
3. Import/configure/publish the cloud n8n workflows and prove signed dispatch plus callback against the actual cloud instance.
4. Confirm whether the intended Supabase schema is the generic project/job registry or the separate Artifact Hub PostgreSQL database; apply only reviewed migrations to the correct database.
5. Validate RLS access patterns and least-privilege service-role use with authenticated integration tests.
6. Complete tool broker, isolated sandbox, tenant/project scoping, evidence provenance, independent AEGIS PRIME release gate, backup/restore drill and rollback evidence from the MIRIN v2 activation baseline.
7. Execute full CI, container smoke tests, PowerShell/API tests (deferred until final integration), Android/Windows packaging and signed release verification on the final integrated commit.

Live state is a point-in-time snapshot and must be rechecked before activation. No external workers or n8n workflows are enabled by this documentation update.
