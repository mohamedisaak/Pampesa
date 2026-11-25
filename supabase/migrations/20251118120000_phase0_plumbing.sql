-- Phase 0: database plumbing (no business tables yet; Phase 1 adds tenancy schema).

create extension if not exists "pgcrypto" with schema extensions;

create schema if not exists private;
comment on schema private is 'Security definer helpers and non–API-exposed objects for Pampesa.';

revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function public.set_updated_at() is 'Trigger helper to maintain updated_at columns (Phase 1+ tables).';