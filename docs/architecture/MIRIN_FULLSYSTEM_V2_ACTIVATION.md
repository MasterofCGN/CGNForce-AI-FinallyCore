# MIRIN Full System v2.0.0 — Integration & Activation Record

**Source specification:** MIRIN Full System Engineering Blueprint v2.0.0 (2027-01-01)  
**Target repository:** MasterofCGN/CGNForce-AI-FinallyCore  
**Integration status:** Architecture baseline recorded; runtime activation pending verification.

## Purpose

Adopt MIRIN as the orchestration and governance control plane for the existing modular CGN platform. MIRIN coordinates work; specialist agents execute within scoped permissions; policy authorizes; sandbox contains; QA and Security verify; AEGIS PRIME audits independently; Release Control enforces gates; the human owner retains authority over high-impact actions.

## Required architecture

- Command/API: authenticated request handling, tenant/project scoping, validation and rate limits.
- Orchestration: task graph, dependency-cycle detection, routing, state transitions and idempotency.
- Specialist runtime: versioned agent identity, model/prompt/tool-policy versions, budgets and scoped execution.
- Tool broker and sandbox: allowlisted tools, schema validation, isolated branch/worktree execution, bounded resources and restricted egress.
- Governance: risk tiers L1–L4, approval bound to exact action digest, expiry, target and environment; kill switch.
- Evidence and audit: immutable evidence references, checksums, correlation IDs and append-only privileged-action audit.
- Quality and release: unit/integration/contract/E2E/security/resilience/AI evaluations, independent AEGIS PRIME decision, protected staging and production release.
- Operations: OpenTelemetry-compatible telemetry, alerts, backups, restore drills, rollback and incident runbooks.

## Agent registry baseline

Register these stable agent keys with versioned definitions and per-agent tool allowlists:

`mirin_commander`, `product_strategy`, `research_analyst`, `design_experience`, `solution_architect`, `software_engineering`, `ai_data`, `automation_integration`, `quality_engineering`, `security_privacy`, `devops_sre`, `release_control`, `aegis_prime`, `documentation_localization`.

Agent lifecycle: `registered -> enabled -> assigned -> running -> completed|failed|blocked|cancelled`. Additional states: `disabled`, `quarantined`, `awaiting_approval`. No agent may grant or elevate its own permissions. AEGIS PRIME must remain independent from the artifact-producing agent.

## Existing repository integration boundaries

The existing repository inventory records the Artifact Hub workforce registry, durable queue and authenticated APIs, Command Deck, AI Center, n8n workflows and domain-worker adapters. It also records that live inference depends on provider credentials and administrator activation; n8n workflows require import/configuration and signed callback verification; domain workers require real provider callbacks and hosting. This integration record does not override those constraints.

## Activation sequence

1. Reconcile this baseline with current Artifact Hub schemas and agent registry; do not create duplicate agents.
2. Add or migrate database entities for tenants, users, roles/permissions, projects, tasks/dependencies, assignments, agent runs, tool invocations, artifacts, evidence, approvals, audit events and deployments.
3. Register the 14 agent definitions with explicit model provider/name, prompt version, tool policy version, budgets and enabled state. Keep privileged agents disabled until policy and owner approvals are configured.
4. Configure PostgreSQL, Redis, S3-compatible storage, OIDC, provider secret references, worker limits and sandbox isolation through managed/local secret stores. Never commit credentials.
5. Import n8n workflows and configure signed worker callbacks only after endpoint and secret configuration.
6. Run migrations, API/worker health checks, contract tests, tenant-isolation tests, policy tests, retry/idempotency tests, audit integrity tests and sandbox isolation tests.
7. Run one low-risk non-production task and verify persisted run, tool invocation, artifact/evidence digests and audit trail.
8. Enable agents incrementally after evidence passes. Keep production deployment and destructive operations behind explicit human approval.
9. Enable AEGIS PRIME as an independent evidence reviewer; missing evidence is UNVERIFIED and blocks release.
10. Promote only immutable, scanned and approved artifacts through staging; production requires protected approval and rollback readiness.

## Required configuration

Use the variable contract in the source blueprint: `APP_ENV`, `DATABASE_URL`, `REDIS_URL`, object-storage endpoint/bucket/credentials, OIDC issuer/client settings, AI provider/model/secret reference, request timeout/retry/cost budget, worker concurrency/task timeout, sandbox CPU/memory/network policy, audit retention, approval TTL and kill-switch state.

All secret values must remain outside source control. Production must reject placeholder credentials and incomplete OIDC, database, storage, provider or sandbox configuration.

## Acceptance gates

- API/auth/RBAC and tenant isolation pass.
- Task graph rejects dependency cycles; idempotency and bounded retry behavior pass.
- Tool broker denies non-allowlisted calls; sandbox cannot access production secrets.
- Approval expiry and action-digest mismatch block execution.
- Audit persistence is durable before privileged action success.
- Evidence checksums and artifact provenance validate.
- AEGIS PRIME returns a signed gate decision based on stored evidence.
- Backup restore, kill switch, health monitoring and rollback are tested.
- Web, Android and Windows builds have platform-specific test and signing evidence.

Status values are strictly PASS, CONDITIONAL, FAIL or UNVERIFIED. Missing test or deployment evidence is UNVERIFIED, never PASS.

## Current activation status

**Architecture baseline:** recorded by this document.  
**Repository runtime deployment:** not performed by this documentation change.  
**Database migration and agent registration:** pending authenticated environment access and compatibility review.  
**Provider, OIDC, n8n and worker connectivity:** pending live configuration and tests.  
**Production readiness:** UNVERIFIED until all mandatory gates and human approvals are evidenced.

## Source of truth

The full engineering blueprint supplied for this task is the normative source for detailed SQL, API contracts, threat model, retry policy, CI/CD, platform packaging, SRE, DR and acceptance requirements. This record is an integration/activation companion, not a replacement for the full specification.
