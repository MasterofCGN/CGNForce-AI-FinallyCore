# Cloud Worker Dispatch Operations

## Dispatch ownership

The AI Center validates the signed envelope against the persisted job and then performs a conditional database update from `queued` to `running`. The conditional update is the dispatch claim. It is atomic across API processes and only the request that changes the row may contact a worker.

The worker request includes all three identifiers:
- `job_id` and `x-cgn-job-id`
- `idempotency_key` and `idempotency-key`
- the original signed dispatch envelope

Workers must persist an idempotency record before performing external side effects. Repeated deliveries with the same job ID or idempotency key must return the prior result rather than run the operation again. Callbacks must use the configured callback signature and preserve terminal-state immutability.

## Ambiguous dispatch outcomes

A timeout, connection reset, or non-success HTTP response does not prove that the worker did not start. In those cases, AI Center deliberately leaves the job in `running` and returns HTTP 502 with the job ID. It does not reset the job to `queued`, because doing so could duplicate a media render, publishing action, or external transaction.

The worker should callback with `succeeded` or `failed` after it has a definitive outcome. If no callback arrives, an operator must inspect worker execution state using the job ID and idempotency key before changing the job. Only after confirming that no execution or side effect exists may the job be moved back to `queued` for a controlled retry. If the worker completed but callback delivery failed, replay the signed callback instead of dispatching the job again.

## Operational checks

1. Inspect `GET /api/v1/jobs/:id` and record status, retry_count, timestamps, and idempotency key.
2. Check the target worker's execution ledger using the same job ID and idempotency key.
3. If the worker completed, replay its signed callback.
4. If the worker definitively never started, requeue once through a privileged, audited operator procedure.
5. Never requeue a `running` job based only on elapsed time or an HTTP 502 response.
