# CGNForce AI — Free-tier Agent Storage and Callable Runtime

Updated: 30 December 2026

## Decision

Stop creating AI agents in Base44. Keep specialist definitions in this repository and run them through the existing Artifact Hub workforce engine. Use a provider-neutral runtime contract, with Cloudflare Workers AI as the first no-cost inference provider and Supabase Free as an optional managed database/object-storage tier.

This is a free-tier evaluation/development topology, not a promise of 24/7 production availability or unlimited inference.

## Target topology

```text
GitHub (source of truth)
  ├── apps/artifact-hub/src/agent-workforce.ts (19 executable profiles: 16 discipline specialists + Mirin, Chief Analyst Engineer and Fullbuild Promax)
  ├── tests, migrations, runbooks
  └── GitHub Actions (build / test / container smoke)
           |
           v
Artifact Hub (existing Express + PostgreSQL runtime)
  ├── ai_agents (registry + enabled state)
  ├── ai_workforce_runs (parent workflow)
  ├── ai_agent_runs (durable queue / result / retry / DLQ)
  └── OpenAI-compatible provider adapter
           |
           v
Cloudflare Workers AI (inference, free allocation)
           |
           v
Command Deck (apps/control-panel) — operator UI

Optional managed data services:
Supabase Free — PostgreSQL/Auth/Storage, subject to quotas and inactivity pause.
```

No Base44 agent records are required. The legacy `apps/base44-specs/openapi.yaml` may remain as a historical API contract; it is not a runtime dependency.

## Free-tier facts and constraints

| Service | Free allowance / capability | Constraint |
|---|---|---|
| Cloudflare Workers AI | 10,000 Neurons per day on Workers Free; 50+ models in the catalog | Model-specific access/rate limits; free allocation is not unlimited |
| Cloudflare Workers | 100,000 requests/day on Free | 10 ms CPU time per invocation; existing Node/Express services are not drop-in Workers |
| Cloudflare D1 | 5 GB total storage; 5 million rows read/day; 100,000 rows written/day | SQLite semantics; not a drop-in replacement for the current PostgreSQL schema |
| Supabase Free | 500 MB Postgres, 1 GB Storage, 5 GB egress, 50,000 MAU | Projects can pause after 7 days of low activity; no production SLA |
| Hugging Face Inference Providers | No included credits for Free users | Not a zero-cost inference option for sustained API calls; CPU Spaces sleep when inactive |

Sources: Cloudflare [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Workers pricing and limits](https://developers.cloudflare.com/workers/platform/pricing/), [Workers AI overview](https://developers.cloudflare.com/workers-ai/); Supabase [pricing](https://supabase.com/pricing), [free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing); Hugging Face [Inference Providers pricing](https://huggingface.co/docs/inference-providers/pricing), [Spaces overview](https://huggingface.co/docs/hub/spaces-overview).

## Configure Cloudflare Workers AI

The current `apps/artifact-hub/src/agent-runtime.ts` adapter sends OpenAI-compatible `POST /chat/completions` requests. Configure its existing environment variables; no provider-specific code fork is required.

1. Create or use a Cloudflare account.
2. In Cloudflare dashboard, create an API token with the minimum Workers AI invocation permission required by the account.
3. Copy the account ID from the dashboard.
4. Choose a model that is currently available to the Workers Free plan in the Workers AI model catalog.
5. Configure the Artifact Hub runtime environment:

```dotenv
AI_AGENT_WORKER_ENABLED=false
AI_PROVIDER_BASE_URL=https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1
AI_PROVIDER_API_KEY=<CLOUDFLARE_API_TOKEN>
AI_PROVIDER_MODEL=<AVAILABLE_MODEL_ID>
AI_PROVIDER_DATA_APPROVED=false
AI_AGENT_DAILY_RUN_LIMIT=50
AI_AGENT_TIMEOUT_MS=90000
AI_AGENT_MAX_OUTPUT_TOKENS=3000
AI_AGENT_POLL_MS=1500
```

The adapter appends `/chat/completions` to the base URL and sends the token as a Bearer credential. Do not put the account token in Git, client-side JavaScript, issue comments or task context. Use a server-side secret manager or an untracked `.env` file.

6. First run provider connectivity and response-format tests in a non-production environment.
7. Review the provider's data handling and the task's data classification. Set `AI_PROVIDER_DATA_APPROVED=true` only after the data owner approves the specific data transfer.
8. Enable the worker only after all tests pass: `AI_AGENT_WORKER_ENABLED=true`.
9. Enable one specialist, submit a low-risk test task, inspect the audit/result rows, then expand gradually while monitoring daily Neurons and quota usage.

If the selected model is not eligible for the Free plan, the provider may return an authorization or quota error. Choose a model shown as Free-eligible; do not silently fall back to a paid provider.

## Where data and agent definitions live

- Agent definition and system instruction: version-controlled TypeScript catalog in `apps/artifact-hub/src/agent-workforce.ts`.
- Operational agent registry and enable state: Artifact Hub PostgreSQL `ai_agents`.
- Queue, attempts, output and dead-letter state: `ai_agent_runs`.
- Team orchestration and final status: `ai_workforce_runs`.
- Source code and migration history: GitHub.
- Large files and generated assets: private Supabase Storage bucket (optional), with metadata and SHA-256 in Artifact Hub.
- Credentials: runtime secret store only.

Do not use Cloudflare D1 as a direct replacement for the existing PostgreSQL database without a separate schema/adapter migration and full integration test.

## Deployment boundary

The current Artifact Hub is an Express + PostgreSQL service and the worker runs as a long-lived Node process. Cloudflare Workers AI is an inference provider, not a host for the existing Express container. A free Cloudflare Worker can later serve as an edge gateway, but moving the full Artifact Hub to Workers requires a separate adapter for routing, DB access, background work, and runtime limits.

A free-tier Supabase project can host PostgreSQL/Auth/Storage but may pause after a week of low activity. Before moving the live Artifact Hub database, test the exact PostgreSQL connection string, SSL/pooler mode, schema bootstrap, concurrent queue claiming (`FOR UPDATE SKIP LOCKED`), migrations, backup/restore and end-to-end worker execution. Do not cut over or delete the existing database until those tests pass.

GitHub Actions can build and test the source but is not a 24/7 application host. Keep the local Docker deployment available as a reproducible fallback.

## Activation gates

- [ ] Cloudflare account and scoped API token configured server-side.
- [ ] A currently Free-eligible model selected and verified by a live API test.
- [ ] Provider response parsing and timeout/retry tests pass.
- [ ] Provider data processing approved for the exact data classification.
- [ ] Artifact Hub database and queue health pass.
- [ ] One specialist enabled and completes a real end-to-end task.
- [ ] Audit log, quota accounting and dead-letter behavior verified.
- [ ] No secret appears in Git history, browser bundle or logs.

Until these gates pass, keep all specialists disabled. Defining 19 role profiles is not the same as proving 19 autonomous agents are running. The three project roles remain disabled until provider credentials, data approval and administrator activation are complete.
