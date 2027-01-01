-- Durable worker execution claims shared by every replica.
-- A processing row is intentionally not lease-reclaimed automatically: after a crash
-- the external side effect may already have happened. Operators must reconcile it
-- before replaying, rather than risking an automatic duplicate side effect.
create table if not exists public.worker_job_executions (
  job_id uuid primary key,
  idempotency_key text not null unique,
  worker_name text not null,
  state text not null check (state in ('processing', 'completed')),
  callback_payload jsonb,
  claimed_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint worker_job_executions_completed_payload
    check ((state = 'completed' and callback_payload is not null and completed_at is not null)
        or (state = 'processing' and callback_payload is null and completed_at is null))
);

create index if not exists worker_job_executions_state_claimed_idx
  on public.worker_job_executions (state, claimed_at);

alter table public.worker_job_executions enable row level security;
revoke all on public.worker_job_executions from anon, authenticated;
grant select, insert, update on public.worker_job_executions to service_role;

create or replace function public.cgn_claim_worker_job(
  p_job_id uuid,
  p_idempotency_key text,
  p_worker_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.worker_job_executions%rowtype;
  v_inserted boolean := false;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) = 0
     or length(p_idempotency_key) > 500
     or p_worker_name is null or length(trim(p_worker_name)) = 0 then
    raise exception 'invalid worker claim arguments' using errcode = '22023';
  end if;

  begin
    insert into public.worker_job_executions(job_id, idempotency_key, worker_name, state)
    values (p_job_id, p_idempotency_key, p_worker_name, 'processing')
    on conflict (job_id) do nothing
    returning true into v_inserted;
  exception when unique_violation then
    return jsonb_build_object('outcome', 'conflict');
  end;

  select * into v_row
  from public.worker_job_executions
  where job_id = p_job_id
  for update;

  if not found then
    return jsonb_build_object('outcome', 'conflict');
  end if;
  if v_row.idempotency_key <> p_idempotency_key or v_row.worker_name <> p_worker_name then
    return jsonb_build_object('outcome', 'conflict');
  end if;
  if v_row.state = 'completed' then
    return jsonb_build_object('outcome', 'completed', 'callback', v_row.callback_payload);
  end if;
  if v_inserted then
    return jsonb_build_object('outcome', 'claimed');
  end if;
  if v_row.claimed_at > now() - interval '10 minutes' then
    return jsonb_build_object('outcome', 'processing');
  end if;

  -- A stale processing record is deliberately not reclaimed: processor outcome
  -- is ambiguous after a crash and an automatic retry could duplicate side effects.
  return jsonb_build_object('outcome', 'manual_reconciliation');
end;
$$;

create or replace function public.cgn_complete_worker_job(
  p_job_id uuid,
  p_idempotency_key text,
  p_worker_name text,
  p_callback_payload jsonb
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_callback_payload is null or jsonb_typeof(p_callback_payload) <> 'object' then
    raise exception 'callback payload must be a JSON object' using errcode = '22023';
  end if;

  update public.worker_job_executions
  set state = 'completed',
      callback_payload = p_callback_payload,
      completed_at = now()
  where job_id = p_job_id
    and idempotency_key = p_idempotency_key
    and worker_name = p_worker_name
    and state = 'processing';

  return found;
end;
$$;

revoke all on function public.cgn_claim_worker_job(uuid, text, text) from public, anon, authenticated;
revoke all on function public.cgn_complete_worker_job(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.cgn_claim_worker_job(uuid, text, text) to service_role;
grant execute on function public.cgn_complete_worker_job(uuid, text, text, jsonb) to service_role;
