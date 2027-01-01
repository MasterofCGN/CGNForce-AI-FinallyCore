-- Pin SECURITY DEFINER worker RPCs to trusted system objects.
-- All application tables in these functions are schema-qualified as public.*.
-- pg_catalog keeps built-ins resolvable without trusting caller-controlled schemas.
alter function public.cgn_claim_worker_job(uuid, text, text)
  set search_path = pg_catalog;

alter function public.cgn_complete_worker_job(uuid, text, text, jsonb)
  set search_path = pg_catalog;
