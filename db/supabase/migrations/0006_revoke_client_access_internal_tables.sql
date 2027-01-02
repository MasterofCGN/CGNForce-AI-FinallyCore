-- Internal operational tables are accessed through trusted server-side code.
-- RLS has no client policies by design; revoke table-level grants that RLS
-- does not protect (notably TRUNCATE and TRIGGER) from public API roles.
revoke all privileges on table
  public.ai_workers,
  public.artifacts,
  public.audit_logs,
  public.jobs,
  public.projects,
  public.schedules,
  public.table_name,
  public.worker_job_executions
from anon, authenticated;
