-- Pin the trigger function search_path to trusted system objects only.
-- The function only calls pg_catalog.now() and assigns NEW.updated_at.
-- This prevents mutable object resolution through caller-controlled schemas.
alter function public.set_updated_at()
  set search_path = pg_catalog;
