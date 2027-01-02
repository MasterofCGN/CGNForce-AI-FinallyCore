# CGN Ecosystem System Inventory and Agent Import Status
Updated: 2027-01-02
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
| CGNFlow | workers/cgnflow-auto-gen | Authenticated persistent Docker worker, shared worker-runtime media pipeline and callback contract | Worker service is in Compose; actual model/video provider and render pipeline still require configured credentials and E2E proof |
| CGNMeta | workers/cgnmeta-auto-bot | Authenticated persistent Docker worker and affiliate sync callback contract | Worker service is in Compose; official Shopee API credentials/approval and real feed/publishing integration are not verified |
| CGNReel | workers/cgnreel-auto-bot | Authenticated persistent Docker worker and create/publish callback contract | Worker service is in Compose; real video generation/render/publishing providers and account approval remain unverified |
| Feline Universe | workers/feline-universe | Authenticated persistent Docker worker and character-consistency job contract | Worker service is in Compose; image/video/audio provider configuration and complete production pipeline remain unverified |
| Command Deck / Monitor | apps/control-panel | Responsive dashboard, module map, projects, jobs, artifact vault, AI Workforce, Settings & Connections, API health and job telemetry | UI source present and packaged; worker/provider telemetry and operational controls remain partial; host resource monitor source exists as a local agent; dashboard live ingestion is not yet wired |
| MultiPhone Manager | apps/multiphone-manager | Local ADB agent, authenticated read-only device inventory and device detail (model, Android version, SDK, battery); loopback-only default | Source implementation added; requires Android Platform Tools, device-side USB debugging authorization and CI/runtime validation; scrcpy mirroring and controlled device actions are not yet implemented |
| System Resource Monitor | apps/system-resource-monitor | Authenticated local host agent reporting CPU load average, RAM, filesystem capacity, network interface count and Node process metrics; loopback-only default | Source implementation added with unit tests and token/CORS/rate-limit controls; requires CI and operator-host runtime validation; not yet wired into live dashboard polling |
| Media QC Checker | apps/media-qc-checker | Authenticated local FFprobe service validates streams, duration, resolution, codecs, frame rate and audio metadata under a restricted media root | Source implementation and policy unit tests added; requires FFprobe installation and CI/operator-host validation; does not assess visual quality or platform compliance |
| BaeMoo AI | apps/baemoo-ai | Authenticated chat, PostgreSQL conversation history, runtime gate, session token and user-scoped API bridge | Chat path implemented; actual inference requires provider credentials, data approval and worker enablement |
| AI Image Studio / PetTransform | Command Deck module catalog | Module entries and workflow descriptions in UI | Catalog/UI only; no dedicated source service or provider-backed execution path found in current main tree; provider-backed execution remains gated on approved image/video provider configuration |
| Command Deck | Project baseline port 3002 | Project-chat architecture identifies Command Deck at port 3002; control-panel source is present | Docker Compose inspected does not define a control-panel/Command Deck service; port 3002 deployment not confirmed |
| Workflow automation | workflows/n8n + apps/artifact-hub/n8n | cgn-job loop, operations workflows, artifact intake; compose URLs aligned to webhook paths | Workflow JSON is present but remains inactive until imported, worker endpoint/signature configured and callback tested |

## Verified integration boundaries
- AI Center requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CGN_WEBHOOK_SECRET, N8N_WEBHOOK_URL and N8N_WEBHOOK_SECRET.
- AI Center uses Supabase server-side credentials and exposes health, project, job, artifact and signed callback paths.
- Artifact Hub requires PostgreSQL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD and N8N_WEBHOOK_SECRET. Its API has authenticated artifact CRUD and version history.
- Artifact Hub artifacts include is_enabled, version snapshots and role-gated controls. The AI Workforce registry and durable queue are separate from the generic artifact catalog.
- Command Deck reads authenticated projects/jobs/artifacts and AI Workforce status. Access tokens are session-scoped; provider secrets and Supabase service-role keys remain server-side. Settings & Connections displays live worker/provider/data-approval gates.
- docker-compose.yml defines eight services: artifact-db, artifact-hub, cgn-ai-center, cgnmeta-auto-bot, cgnflow-auto-gen, cgnreel-auto-bot, feline-universe and n8n. Worker services are included in Compose; their provider/business callbacks and external account credentials still determine whether real jobs can complete. MultiPhone runs as a host-side local agent because ADB must access devices authorized on the operator host; it is not a remote Docker device-control plane. The Command Deck static UI is packaged with the client but is not defined as a separate Compose service.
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
4. System Resource Monitor exposes local host metrics; integrate its authenticated endpoint into Command Deck with explicit operator configuration and no public exposure. Artifact Hub has worker process heartbeat, stale-worker detection, live queue counts and Command Deck liveness telemetry. Remaining: multi-instance worker capacity planning, verify domain-worker registration/heartbeat against live services, watchdog alert delivery and retry/dead-letter operator actions.
5. Media QC Checker provides technical metadata gates only; visual/brand/content-policy review remains a separate workflow. Extend system overview telemetry with provider quota/cost and recent audit events; current workforce endpoint reports agent counts, worker liveness, queue state and 24-hour run/token usage (provider cost is not estimated without an authoritative pricing contract).
6. Backup/restore PowerShell scripts exist; remaining: execute and record a restore drill for PostgreSQL and n8n volumes, including integrity verification.
7. Add vector-store ingestion/retrieval, permission-scoped tool runtime and human review/approval UI as separate security-reviewed releases.

## Acceptance criteria
- Agent manifests can be imported repeatedly without duplicate records.
- Disabled agents cannot receive dispatch.
- Enabling an agent requires compatible runtime and passing health/smoke checks.
- Each worker reports idle/busy/offline/disabled heartbeat and only enabled idle workers are dispatched.
- Dashboard shows live API, DB, n8n, worker, agent and queue status from APIs, not hardcoded UI labels.
- Every external provider call has timeout, retry policy, usage/cost logging, secret isolation and auditable outcome.
