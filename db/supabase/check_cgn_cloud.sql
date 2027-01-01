-- Read-only preflight for the existing CGN core schema.
select expected.table_name,
       c.oid is not null as exists_in_public,
       coalesce(c.relrowsecurity, false) as rls_enabled
from (values ('projects'), ('jobs'), ('artifacts'), ('schedules'), ('audit_logs'), ('ai_workers'))
  as expected(table_name)
left join pg_namespace n on n.nspname = 'public'
left join pg_class c on c.relnamespace = n.oid
  and c.relname = expected.table_name and c.relkind = 'r'
order by expected.table_name;

select exists (
  select 1 from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public' and t.relname = 'jobs' and c.contype = 'u'
    and pg_get_constraintdef(c.oid) = 'UNIQUE (idempotency_key)'
) as jobs_idempotency_unique;
