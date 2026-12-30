# BaeMoo AI module

BaeMoo is the authenticated companion chat workspace inside CGNForce AI FinallyCore.

## Implemented

- Authenticated chat through CGN AI Center and the Artifact Hub internal identity bridge.
- PostgreSQL-persisted conversations and messages, scoped to the authenticated user.
- Conversation history list and restore.
- OpenAI-compatible provider inference through the shared server-side AI runtime adapter.
- Fail-closed inference gate: worker enabled, provider configuration present and data processing approved.
- Per-user rolling 24-hour message budget, bounded message/history context and credential-pattern rejection.
- Server-side provider keys only; the browser receives no provider secret.
- Local browser preferences and model/dataset metadata selection; these do not download model weights or upload training data.
- Honest runtime status: provider-owned GPU/VRAM and tokens/sec are not fabricated.

## Connect

1. Open **บัญชีผู้ใช้และ API Connection**.
2. For Desktop local proxy, leave API Base URL blank. For Android or remote use, enter the HTTPS CGN AI Center API URL.
3. Sign in through the platform and paste a Supabase user access token. Never use a service-role key.
4. The page verifies the user through `GET /api/v1/workforce/me`.
5. Chat becomes available only when `GET /api/v1/workforce/status` reports `inference_ready=true`.

The server must have `AI_AGENT_WORKER_ENABLED=true`, a valid `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY`, `AI_PROVIDER_MODEL`, and `AI_PROVIDER_DATA_APPROVED=true`. These values belong in the private server `.env` or secret manager and require a service restart after changes.

## API and data model

- `GET /api/v1/baemoo/conversations`
- `POST /api/v1/baemoo/conversations`
- `GET /api/v1/baemoo/conversations/:id/messages`
- `POST /api/v1/baemoo/conversations/:id/messages`

CGN AI Center validates the Supabase user token and signs an HMAC-SHA256 internal request to Artifact Hub. Artifact Hub verifies the identity, checks conversation ownership, enforces the message budget and persists user/assistant messages in `baemoo_conversations` and `baemoo_messages`.

## Not included

Local model weight download, training/fine-tuning, arbitrary plugin execution, privileged server configuration and provider-specific GPU telemetry are not implemented. These require separate storage, sandbox, approval and release contracts. The chat agent has no tools and cannot perform external side effects.
