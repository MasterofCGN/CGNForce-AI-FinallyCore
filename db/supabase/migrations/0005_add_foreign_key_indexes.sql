-- Cover foreign-key lookups identified by the hosted Supabase Database Linter.
-- These indexes support joins and parent-row delete/update checks; they do not
-- change application data or foreign-key semantics.

create index if not exists ai_workers_current_job_id_idx
  on public.ai_workers (current_job_id)
  where current_job_id is not null;

create index if not exists schedules_project_id_idx
  on public.schedules (project_id);
