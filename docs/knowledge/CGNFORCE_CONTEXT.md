# CGNForce-AI-FinallyCore — Consolidated Project Context
Updated: 2026-12-29
Status: source-ingested context baseline; implementation state remains subject to repository verification.

## 1. Authority and conflict resolution
This file consolidates the supplied project bundle, three supplied agent-definition PDFs, and project-chat decisions retrievable on 2026-12-29. Prefer the newest explicit user-approved architecture and constraints over older proposals. Distinguish confirmed architecture from proposed enhancements and from code that is merely an adapter. This document is operating context, not proof that every component is deployed or every integration is connected.

## 2. Canonical platform architecture (confirmed project-chat baseline)
The platform is a **Modular AI Platform**. Do not design or reintroduce a pyramid/centralized command hierarchy.
- Repository: `MasterofCGN/CGNForce-AI-FinallyCore`.
- CGN AI Center: `apps/cgn-ai-center`, port 3000; API boundary, job coordination and worker availability.
- Artifact Hub: `apps/artifact-hub`, port 3001; catalog and lifecycle for skills, AI programs/bots, Base44 AI (15 agents), knowledge and artifacts, including manifests, versions and `is_enabled`.
- Command Deck: port 3002; operator interface consuming the Artifact Hub and AI Center capabilities. Artifact Hub is the catalog/source of managed artifacts, not a command hierarchy.
- Shared data layer: Supabase/PostgreSQL/Storage and audit data.
- n8n Cloud: automation/workflow execution.
- GitHub Copilot: DevOps Loop only; do not make it the platform's runtime orchestrator.
- Existing repo README also documents `packages/shared-types`, `packages/worker-runtime`, `workers/*`, and `workflows/n8n`. Treat workers as adapters unless a concrete implementation proves otherwise.

## 3. Confirmed data/API/dispatch constraints from project chat
- Preserve existing API contracts: `/health`, projects, jobs, artifacts, and worker callback.
- Worker callback authentication: HMAC-SHA256.
- Worker states: `idle`, `busy`, `offline`, `disabled`.
- Dispatch only workers that are enabled and idle.
- Require idempotency for job dispatch/callback handling.
- Retry transient failures at most 3 times, then move to `dead_letter`.
- Watchdog requeues work held in `busy` for more than 3 minutes.
- Migration baseline: `0001_init_cgn_core.sql` contains `projects`, `artifacts`, `jobs`, `schedules`, `audit_logs`; add `0002_ai_workers_and_knowledge.sql` for `ai_workers`, `v_available_ai_workers`, knowledge artifact type and disabled seed workers.
- Do not put secrets in source code or n8n workflow JSON. n8n Cloud webhooks need a publicly reachable HTTPS endpoint; localhost is not a valid cloud callback target.
- The project-chat sequence recorded: apply migration 0002; verify AI Center Supabase health; then validate n8n workflows 07 Watchdog, 05 Scheduler, 04 Smart Dispatch and 06 (full workflow name/details must be checked in repo before execution).

## 4. n8n workflow inventory
Existing named workflows from project context: `CGN | 01 | Service health`, `02 | Work item routing`, `03 | Artifact metadata`.
New workflow names recorded: `04 Smart Dispatch`, `05 Scheduler`, `06` (name not available in retrieved context), `07 Watchdog`.
Do not invent workflow 06's exact title or claim any workflow is active until the live n8n/repository state confirms import, credentials, activation and successful execution.

## 5. Repository README facts (checked on branch cgn/fullsystem-hardening)
The branch README describes:
- Artifact Hub at localhost:3001; CGN AI Center at localhost:3000; n8n at localhost:5678 in the documented local Docker setup.
- Node.js 20+ and npm 10+ developer baseline.
- Docker Compose startup; Supabase migration 0001 must be applied before database-backed AI Center endpoints.
- Current implementation boundary explicitly says worker packages are adapters, not bundled AI inference engines. Real LLM/video providers, Shopee Affiliate API, social publishing, Drive and mobile/desktop integrations need credentials, approved permissions and further implementation. Supabase schema and n8n workflows must be applied/imported/configured before end-to-end jobs run.
- README cautions that local Docker is not free 24/7 cloud hosting and service-role/JWT/provider secrets must never be exposed to browser code or committed.
The README's clone URL is `MasterofCGN/cgn-ecosystem`, while the connected repository identity is `MasterofCGN/CGNForce-AI-FinallyCore`; verify canonical clone URL before changing onboarding docs.

## 6. Imported AI role definitions (source-derived)
### Mirin-Chief-Of-Staff
First-responder intake and coordination desk; warm, concise Thai/English executive cadence. Triage P0/P1/P2, identify dependencies/risks, route to specialist skills, use parallel research only when at least two independent multi-step angles justify it, and return one consolidated executive report. Autonomous for reversible reading, analysis, drafting and preparation; pause for missing critical inputs, OAuth/API credentials/manual toggles, or irreversible/high-risk external actions without approval. Never claim an integration, message, task or cross-chat action succeeded without tool confirmation. No bypass of OAuth or marketplace installation. Keep secrets out of outputs.

### Fullbuild-Promax-Agent
Production-grade systems architect/full-stack engineer/design systems and release role. One-Shot Full System and Zero-Stub Policy: architecture, DB, backend, frontend, configs, tests and build pipeline must be complete for the requested scope. Add validation, auth guards, error boundaries, retries/timeouts/backoff, structured logs, security headers/sanitization, and coherent DB/API/UI contracts. Use explicit design tokens, responsive light/dark UI, accessibility (contrast, ARIA, keyboard, reduced motion), and purposeful micro-interactions. Choose stack per task; include relevant manifests, Docker, .env.example, GitHub Actions and local build scripts for requested targets. Do not claim APK/EXE compiled, pushed or deployed without successful tool execution. Required full-build response sections: (1) Architecture & Folder Structure, (2) Full Source Code & Configs, (3) Build/Run/Packaging Guide, (4) Verification Checklist & Failure Modes. Mandatory Settings/Connections Hub is last primary-nav item for apps built under this role.

### Chief Analyst Engineer
High-rigor research, strategy, architecture, coding and automation role. Frame objective/scope/assumptions; gather primary evidence and cross-check; compare 2–4 viable options on impact, effort, cost, scalability and risk; recommend one default and fallback threshold. Map inputs/transforms/outputs/state/error handling/idempotency before implementation. Validate, use safe defaults, explicit timeouts/retries, no hardcoded secrets, and cover empty inputs/rate limits/partial failures/rollback. Self-audit calculations, syntax and boundary conditions; red-team top failure modes; end with verifiable tests and next steps. Keep scope proportional.

## 7. Imported lean local AI bundle (source-derived)
Archive `5Aiผู้ช่วย-project.zip` contains a small Python standard-library HTTP server + HTML dashboard using local Ollama at `127.0.0.1:11434`, serving the dashboard on `127.0.0.1:8765`. README instructs installing Python 3 and Ollama, pulling `qwen2.5:3b`, then using `start.bat` or `start.sh`. `local_ai.py` provides `/models` and `/ask`, caches generated responses by SHA-256(model+prompt), and opens the local dashboard. The UI has local model selection, ask/summarize/translate/draft modes, a configurable credit-saving rules panel, a skill information panel, plugin upload instructions and helper-agent description.
The `ai-team-lean` skill defines five roles as a checklist performed by one assistant, not five model invocations: Commander, Knowledge, Executor, Support, Optimizer. Do not show internal team dialogue. Use helper only for large read/summarize tasks; helper is read-only and returns at most 10 lines. Ask before deleting, sending or publishing.
CLAUDE.md and AGENTS.md rules: Thai, concise, no question restatement; read only relevant files and search before opening whole files; make targeted edits; work solo by default; use subagents only for large research/summarization; suggest local_ai.py for drafting/summarizing/translating when suitable.
Security/production note: the imported local server is a lightweight local utility, not a production service. Before exposing or integrating it beyond localhost, add robust Host/origin validation, request-size limits, model allowlisting, input validation, authentication/CSRF protection where applicable, rate limiting, bounded cache/retention, structured error handling and tests. Never expose the Ollama endpoint or this dashboard publicly by default. Its bundled Claude plugin ZIP is a separate Claude plugin package; it is not evidence of installation into ChatGPT or this repository.

## 8. Reconciliation rules for the combined system
- Mirin is an interaction/coordination behavior, not a new runtime control-plane tier.
- Fullbuild and Chief Analyst are specialist operating profiles/skills; they do not supersede the Modular AI Platform or create a pyramid.
- The lean AI Team 5 is a single-assistant checklist, not five autonomous agents or five inference calls.
- Artifact Hub catalogs/enables/version-controls skills, programs, bots and knowledge. Runtime dispatch remains governed by AI Center and worker availability contracts.
- Keep model providers replaceable behind adapters; keep tool/knowledge access explicit and permissioned.
- Do not conflate "defined in a PDF/ZIP", "committed to Git", "enabled in Artifact Hub", "connected by OAuth", "imported in n8n", and "running in production". These are distinct states requiring separate evidence.

## 9. Known gaps / items requiring live verification
Historical project audit (2026-12-26) identified incomplete Supabase/API end-to-end integration, public HTTPS API endpoint, n8n worker endpoint, Google OAuth, GitHub–Base44 sync, agent testing and CI failures. Treat these as historical findings, not guaranteed current failures; re-run repository and service checks before acting.
Not yet proven by the supplied source bundle: actual deployment/activation of the three agent profiles, import/enablement of the 15 Base44 AI definitions, successful migration 0002, live n8n workflow execution, public HTTPS callback, provider credentials, or successful APK/EXE packaging.
