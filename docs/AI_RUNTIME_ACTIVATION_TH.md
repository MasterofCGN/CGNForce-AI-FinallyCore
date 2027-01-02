# AI Runtime Preflight and Activation

This preflight checks the private .env without printing credentials. It does not enable specialist records or publish external content.

## Prerequisites

- Run from the repository root on the host that runs Docker Compose.
- Configure AI_PROVIDER_BASE_URL, AI_PROVIDER_API_KEY, and AI_PROVIDER_MODEL in the untracked .env.
- Set AI_PROVIDER_DATA_APPROVED=true only after the data owner approves the provider and the categories of data that may be sent.
- The selected model must be available to the account and plan. The script never falls back to a paid provider.

## Commands (PowerShell)

    Set-ExecutionPolicy -Scope Process Bypass
    .\scripts\test-ai-runtime.ps1
    .\scripts\test-ai-runtime.ps1 -ProbeProvider
    .\scripts\test-ai-runtime.ps1 -ProbeProvider -EnableWorker
    docker compose up -d --no-deps --force-recreate artifact-hub
    docker compose logs --tail=100 artifact-hub

EnableWorker always performs a live inference probe first, creates a timestamped .env backup, and only then changes AI_AGENT_WORKER_ENABLED=true. It does not enable all 19 specialist records. An authorized Artifact Hub administrator must enable specialists through the authenticated API/UI, starting with one low-risk role and checking /api/workforce/status and its completed run before expanding.

## Expected failure modes

- Missing/placeholder key or model: configure correct server-side values; do not paste them into chat, GitHub issues, or source control.
- HTTP 401/403: verify the provider token and its minimum required inference permission.
- HTTP 404: verify the OpenAI-compatible base URL and model identifier.
- HTTP 429: wait for quota reset or reduce run volume; do not silently switch to a paid model.
- Timeout/network error: verify host egress, DNS, provider status and timeout configuration.
- AI_PROVIDER_DATA_APPROVED is not true: obtain data-owner approval before running the probe or enabling inference.

The script suppresses provider response bodies and credential values. Keep .env and its timestamped backups outside Git and protect them with host-level access controls.
