# Durable Worker Idempotency

## Deployment

1. Apply `db/supabase/migrations/0002_worker_job_idempotency.sql` to the Supabase project used by the workers.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the server-side environment used by Docker Compose. The service-role key must never be sent to a browser, mobile app, or public repository.
3. Rebuild and redeploy all four worker services together: CGNMeta, CGNFlow, CGNReel and Feline Universe.
4. Confirm each worker's `/health` endpoint reports `ready`.

The worker runtime reads these Compose values as `CGN_SUPABASE_URL` and `CGN_SUPABASE_SERVICE_ROLE_KEY`. Startup fails closed when either value is absent or invalid.

## Execution protocol

- Every queued job is atomically claimed in `public.worker_job_executions` before its processor is invoked.
- `job_id` is the primary key and `idempotency_key` is unique across the table.
- A concurrent replica receives `processing` and does not invoke the processor.
- A completed record stores the callback payload. A later delivery can restore that callback without repeating the processor.
- A processor failure is also persisted as a completed failed callback. Replaying a failed job requires a new job identity after the underlying issue is fixed.
- A processing claim older than ten minutes returns `manual_reconciliation`. The runtime quarantines the local queue record and will not automatically execute it again.

## Operator reconciliation

Inspect ambiguous jobs using the Supabase SQL editor:

```sql
select job_id, idempotency_key, worker_name, state, claimed_at, completed_at
from public.worker_job_executions
where state = 'processing'
order by claimed_at asc;
```

Before taking action, inspect provider logs and downstream systems using the job's idempotency key. If the external effect completed, do not rerun it; reconcile the business record and arrange callback recovery. If the effect definitely did not occur, an operator may remove the stale claim only after confirming no worker is still processing it:

```sql
delete from public.worker_job_executions
where job_id = '00000000-0000-4000-8000-000000000000'
  and state = 'processing';
```

Replace the UUID with the verified job ID. This deletion is intentionally not exposed as an application endpoint. Re-dispatch with a new job only after the operator has documented the previous outcome.

## Delivery guarantee and limits

This design provides a shared atomic claim and suppresses concurrent duplicate execution across replicas. It deliberately does not claim universal exactly-once external side effects. A process can crash after an external provider commits an effect but before the durable completion RPC. The claim then remains ambiguous and requires reconciliation. Every external provider that supports idempotency should receive the same stable job idempotency key. For providers without idempotency support, the processor must reconcile the provider's state before any replay.

The worker queue volume remains a local durable spool. For multi-replica deployments, each replica should use its own queue volume; Supabase is the shared coordination authority. Do not mount one writable queue directory across replicas unless the filesystem provides reliable cross-host atomic rename and locking semantics.
