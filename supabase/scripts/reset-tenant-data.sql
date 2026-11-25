-- Maintainer script: wipe tenant data and auth users on a linked Supabase project.
-- Keeps schema, platform_roles, platform_permissions, organisation_permissions, fuel_products catalog.
--
-- Run in Supabase SQL Editor (postgres) or:
--   supabase db execute --linked -f supabase/scripts/reset-tenant-data.sql
--
-- Back up first. Re-create platform admins per supabase/PLATFORM_ADMIN.md after new sign-ups.

begin;

-- All organisation-owned rows (stations, shifts, customers, expenses, etc.) cascade from here.
truncate table public.organisations restart identity cascade;

truncate table public.profiles restart identity cascade;

truncate table public.platform_profiles restart identity cascade;
truncate table public.platform_audit_logs restart identity cascade;

-- Clear every login (attendants, managers, owners, platform staff).
delete from auth.users;

commit;