-- Phase 1: Authentication, organisations, stations, roles, permissions, RLS.

-- ---------------------------------------------------------------------------
-- Enums (as check constraints via types)
-- ---------------------------------------------------------------------------
create type public.organisation_status as enum ('active', 'suspended', 'closed');
create type public.member_status as enum ('active', 'invited', 'suspended', 'removed');
create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');
create type public.station_status as enum ('active', 'inactive', 'closed');
create type public.platform_profile_status as enum ('active', 'suspended');

-- ---------------------------------------------------------------------------
-- Profiles (1:1 auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at ();

-- ---------------------------------------------------------------------------
-- Platform RBAC (catalog)
-- ---------------------------------------------------------------------------
create table public.platform_permissions (
  id uuid primary key default gen_random_uuid (),
  code text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.platform_roles (
  id uuid primary key default gen_random_uuid (),
  code text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

create table public.platform_role_permissions (
  platform_role_id uuid not null references public.platform_roles (id) on delete cascade,
  platform_permission_id uuid not null references public.platform_permissions (id) on delete cascade,
  primary key (platform_role_id, platform_permission_id)
);

create table public.platform_profiles (
  id uuid primary key default gen_random_uuid (),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  platform_role_id uuid not null references public.platform_roles (id),
  status public.platform_profile_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger platform_profiles_set_updated_at
before update on public.platform_profiles
for each row
execute function public.set_updated_at ();

create table public.platform_audit_logs (
  id uuid primary key default gen_random_uuid (),
  actor_user_id uuid references auth.users (id),
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Organisation RBAC catalog
-- ---------------------------------------------------------------------------
create table public.organisation_permissions (
  id uuid primary key default gen_random_uuid (),
  code text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Organisations & membership
-- ---------------------------------------------------------------------------
create table public.organisations (
  id uuid primary key default gen_random_uuid (),
  name text not null,
  legal_name text,
  registration_number text,
  contact_phone text,
  contact_email text,
  address text,
  status public.organisation_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organisations_set_updated_at
before update on public.organisations
for each row
execute function public.set_updated_at ();

create table public.organisation_roles (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  code text not null,
  name text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organisation_id, code)
);

create table public.organisation_role_permissions (
  organisation_role_id uuid not null references public.organisation_roles (id) on delete cascade,
  organisation_permission_id uuid not null references public.organisation_permissions (id) on delete cascade,
  primary key (organisation_role_id, organisation_permission_id)
);

create table public.organisation_members (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.member_status not null default 'active',
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, user_id)
);

create trigger organisation_members_set_updated_at
before update on public.organisation_members
for each row
execute function public.set_updated_at ();

create table public.organisation_member_roles (
  organisation_member_id uuid not null references public.organisation_members (id) on delete cascade,
  organisation_role_id uuid not null references public.organisation_roles (id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (organisation_member_id, organisation_role_id)
);

create table public.organisation_invitations (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  email text not null,
  organisation_role_id uuid not null references public.organisation_roles (id),
  token uuid not null default gen_random_uuid () unique,
  invited_by uuid not null references auth.users (id),
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organisation_invitations_set_updated_at
before update on public.organisation_invitations
for each row
execute function public.set_updated_at ();

create index organisation_invitations_email_idx on public.organisation_invitations (email);
create index organisation_invitations_org_idx on public.organisation_invitations (organisation_id);

-- ---------------------------------------------------------------------------
-- Stations (minimal Phase 1)
-- ---------------------------------------------------------------------------
create table public.stations (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  station_code text not null,
  address text,
  county text,
  town text,
  timezone text not null default 'Africa/Nairobi',
  currency text not null default 'KES',
  status public.station_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, station_code)
);

create trigger stations_set_updated_at
before update on public.stations
for each row
execute function public.set_updated_at ();

create table public.station_members (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.member_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (station_id, user_id)
);

create trigger station_members_set_updated_at
before update on public.station_members
for each row
execute function public.set_updated_at ();

create table public.station_settings (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null unique references public.stations (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger station_settings_set_updated_at
before update on public.station_settings
for each row
execute function public.set_updated_at ();

create table public.audit_logs (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid references public.organisations (id) on delete set null,
  station_id uuid references public.stations (id) on delete set null,
  actor_user_id uuid references auth.users (id),
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Seed permission catalogs
-- ---------------------------------------------------------------------------
insert into public.organisation_permissions (code, name) values
  ('stations.view', 'View stations'),
  ('stations.create', 'Create stations'),
  ('stations.update', 'Update stations'),
  ('employees.view', 'View employees'),
  ('employees.create', 'Create employees'),
  ('employees.update', 'Update employees'),
  ('employees.deactivate', 'Deactivate employees'),
  ('shifts.view', 'View shifts'),
  ('shifts.start', 'Start shifts'),
  ('shifts.close', 'Close shifts'),
  ('shifts.submit', 'Submit shifts'),
  ('shifts.approve', 'Approve shifts'),
  ('shifts.reopen', 'Reopen shifts'),
  ('tills.view', 'View tills'),
  ('tills.record_movement', 'Record till movements'),
  ('tills.approve_movement', 'Approve till movements'),
  ('credit.view', 'View credit'),
  ('credit.create', 'Create credit sales'),
  ('credit.approve', 'Approve credit'),
  ('credit.record_payment', 'Record credit payments'),
  ('inventory.view', 'View inventory'),
  ('inventory.adjust', 'Adjust inventory'),
  ('inventory.receive_delivery', 'Receive deliveries'),
  ('expenses.view', 'View expenses'),
  ('expenses.create', 'Create expenses'),
  ('expenses.approve', 'Approve expenses'),
  ('reports.view', 'View reports'),
  ('reports.export', 'Export reports'),
  ('subscriptions.view', 'View subscriptions'),
  ('subscriptions.manage', 'Manage subscriptions'),
  ('organisation.manage', 'Manage organisation'),
  ('organisation.invite', 'Invite members');

insert into public.platform_permissions (code, name) values
  ('organisations.view', 'View organisations'),
  ('organisations.manage', 'Manage organisations'),
  ('billing.view', 'View billing'),
  ('billing.manage', 'Manage billing'),
  ('support.access', 'Support access (audited)'),
  ('platform.users.manage', 'Manage platform users');

insert into public.platform_roles (code, name) values
  ('super_administrator', 'Super Administrator'),
  ('platform_administrator', 'Platform Administrator'),
  ('billing_administrator', 'Billing Administrator'),
  ('support_administrator', 'Support Administrator');

insert into public.platform_role_permissions (platform_role_id, platform_permission_id)
select r.id, p.id
from public.platform_roles r
cross join public.platform_permissions p
where r.code = 'super_administrator';

-- ---------------------------------------------------------------------------
-- Private authorization helpers
-- ---------------------------------------------------------------------------
grant usage on schema private to authenticated;
grant usage on schema private to service_role;

create or replace function private.current_user_id ()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid ();
$$;

revoke all on function private.current_user_id () from public;
grant execute on function private.current_user_id () to authenticated, service_role;

create or replace function private.is_platform_admin ()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_profiles pp
    where pp.user_id = auth.uid ()
      and pp.status = 'active'
  );
$$;

revoke all on function private.is_platform_admin () from public;
grant execute on function private.is_platform_admin () to authenticated, service_role;

create or replace function private.is_active_org_member (p_organisation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organisation_members m
    where m.organisation_id = p_organisation_id
      and m.user_id = auth.uid ()
      and m.status = 'active'
  );
$$;

revoke all on function private.is_active_org_member (uuid) from public;
grant execute on function private.is_active_org_member (uuid) to authenticated, service_role;

create or replace function private.has_org_permission (p_organisation_id uuid, p_permission_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organisation_members m
    join public.organisation_member_roles mr on mr.organisation_member_id = m.id
    join public.organisation_role_permissions rp on rp.organisation_role_id = mr.organisation_role_id
    join public.organisation_permissions p on p.id = rp.organisation_permission_id
    where m.organisation_id = p_organisation_id
      and m.user_id = auth.uid ()
      and m.status = 'active'
      and p.code = p_permission_code
  );
$$;

revoke all on function private.has_org_permission (uuid, text) from public;
grant execute on function private.has_org_permission (uuid, text) to authenticated, service_role;

create or replace function private.is_active_station_member (p_station_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.station_members sm
    where sm.station_id = p_station_id
      and sm.user_id = auth.uid ()
      and sm.status = 'active'
  );
$$;

revoke all on function private.is_active_station_member (uuid) from public;
grant execute on function private.is_active_station_member (uuid) to authenticated, service_role;

-- Bootstrap org roles for a new organisation
create or replace function private.bootstrap_organisation_roles (p_organisation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_role_id uuid;
  v_member_role_id uuid;
begin
  insert into public.organisation_roles (organisation_id, code, name, is_system)
  values (p_organisation_id, 'owner', 'Owner', true)
  returning id into v_owner_role_id;

  insert into public.organisation_roles (organisation_id, code, name, is_system)
  values (p_organisation_id, 'member', 'Member', true)
  returning id into v_member_role_id;

  insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
  select v_owner_role_id, p.id from public.organisation_permissions p;

  insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
  select v_member_role_id, p.id
  from public.organisation_permissions p
  where p.code in ('stations.view', 'shifts.view', 'reports.view');
end;
$$;

revoke all on function private.bootstrap_organisation_roles (uuid) from public;
grant execute on function private.bootstrap_organisation_roles (uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Auth trigger: profile on signup
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user ()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user ();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_organisation (
  p_name text,
  p_legal_name text default null,
  p_contact_email text default null,
  p_contact_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_member_id uuid;
  v_owner_role_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.organisations (name, legal_name, contact_email, contact_phone)
  values (p_name, p_legal_name, p_contact_email, p_contact_phone)
  returning id into v_org_id;

  perform private.bootstrap_organisation_roles (v_org_id);

  select id into v_owner_role_id
  from public.organisation_roles
  where organisation_id = v_org_id and code = 'owner';

  insert into public.organisation_members (organisation_id, user_id, status)
  values (v_org_id, auth.uid (), 'active')
  returning id into v_member_id;

  insert into public.organisation_member_roles (organisation_member_id, organisation_role_id)
  values (v_member_id, v_owner_role_id);

  insert into public.audit_logs (organisation_id, actor_user_id, action, target_type, target_id)
  values (v_org_id, auth.uid (), 'organisation.created', 'organisation', v_org_id::text);

  return v_org_id;
end;
$$;

revoke all on function public.create_organisation (text, text, text, text) from public;
grant execute on function public.create_organisation (text, text, text, text) to authenticated;

create or replace function public.accept_organisation_invitation (p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.organisation_invitations%rowtype;
  v_member_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_inv
  from public.organisation_invitations
  where token = p_token
  for update;

  if not found then
    raise exception 'Invitation not found';
  end if;

  if v_inv.status <> 'pending' then
    raise exception 'Invitation is not pending';
  end if;

  if v_inv.expires_at < now() then
    update public.organisation_invitations set status = 'expired' where id = v_inv.id;
    raise exception 'Invitation expired';
  end if;

  if auth.jwt () ->> 'email' is distinct from v_inv.email then
    raise exception 'Invitation email does not match signed-in user';
  end if;

  insert into public.organisation_members (organisation_id, user_id, status)
  values (v_inv.organisation_id, auth.uid (), 'active')
  on conflict (organisation_id, user_id) do update set status = 'active', updated_at = now()
  returning id into v_member_id;

  insert into public.organisation_member_roles (organisation_member_id, organisation_role_id)
  values (v_member_id, v_inv.organisation_role_id)
  on conflict do nothing;

  update public.organisation_invitations
  set status = 'accepted', updated_at = now()
  where id = v_inv.id;

  return v_inv.organisation_id;
end;
$$;

revoke all on function public.accept_organisation_invitation (uuid) from public;
grant execute on function public.accept_organisation_invitation (uuid) to authenticated;

create or replace function public.create_organisation_invitation (
  p_organisation_id uuid,
  p_email text,
  p_role_code text default 'member'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_id uuid;
  v_token uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'organisation.invite') then
    raise exception 'Not authorised to invite';
  end if;

  select id into v_role_id
  from public.organisation_roles
  where organisation_id = p_organisation_id and code = p_role_code;

  if v_role_id is null then
    raise exception 'Role not found';
  end if;

  insert into public.organisation_invitations (
    organisation_id, email, organisation_role_id, invited_by, status
  )
  values (p_organisation_id, lower(trim(p_email)), v_role_id, auth.uid (), 'pending')
  returning token into v_token;

  return v_token;
end;
$$;

revoke all on function public.create_organisation_invitation (uuid, text, text) from public;
grant execute on function public.create_organisation_invitation (uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_permissions enable row level security;
alter table public.platform_roles enable row level security;
alter table public.platform_role_permissions enable row level security;
alter table public.platform_profiles enable row level security;
alter table public.platform_audit_logs enable row level security;
alter table public.organisation_permissions enable row level security;
alter table public.organisations enable row level security;
alter table public.organisation_roles enable row level security;
alter table public.organisation_role_permissions enable row level security;
alter table public.organisation_members enable row level security;
alter table public.organisation_member_roles enable row level security;
alter table public.organisation_invitations enable row level security;
alter table public.stations enable row level security;
alter table public.station_members enable row level security;
alter table public.station_settings enable row level security;
alter table public.audit_logs enable row level security;

-- profiles
create policy profiles_select_own on public.profiles
for select to authenticated
using (id = auth.uid ());

create policy profiles_update_own on public.profiles
for update to authenticated
using (id = auth.uid ())
with check (id = auth.uid ());

-- catalog tables: read-only for authenticated
create policy organisation_permissions_select on public.organisation_permissions
for select to authenticated using (true);

create policy platform_permissions_select on public.platform_permissions
for select to authenticated using (true);

create policy platform_roles_select on public.platform_roles
for select to authenticated using (true);

create policy platform_role_permissions_select on public.platform_role_permissions
for select to authenticated using (true);

-- platform_profiles: self or platform admin
create policy platform_profiles_select on public.platform_profiles
for select to authenticated
using (user_id = auth.uid () or private.is_platform_admin ());

-- platform audit: platform admins only
create policy platform_audit_logs_select on public.platform_audit_logs
for select to authenticated
using (private.is_platform_admin ());

-- organisations
create policy organisations_select on public.organisations
for select to authenticated
using (
  private.is_active_org_member (id)
  or private.is_platform_admin ()
);

create policy organisations_update on public.organisations
for update to authenticated
using (private.has_org_permission (id, 'organisation.manage'))
with check (private.has_org_permission (id, 'organisation.manage'));

-- organisation roles
create policy organisation_roles_select on public.organisation_roles
for select to authenticated
using (private.is_active_org_member (organisation_id));

-- organisation_role_permissions
create policy organisation_role_permissions_select on public.organisation_role_permissions
for select to authenticated
using (
  exists (
    select 1 from public.organisation_roles r
    where r.id = organisation_role_id
      and private.is_active_org_member (r.organisation_id)
  )
);

-- members
create policy organisation_members_select on public.organisation_members
for select to authenticated
using (private.is_active_org_member (organisation_id));

-- member roles
create policy organisation_member_roles_select on public.organisation_member_roles
for select to authenticated
using (
  exists (
    select 1 from public.organisation_members m
    where m.id = organisation_member_id
      and private.is_active_org_member (m.organisation_id)
  )
);

-- invitations: inviters with permission or invitee email match (for accept flow read)
create policy organisation_invitations_select on public.organisation_invitations
for select to authenticated
using (
  private.has_org_permission (organisation_id, 'organisation.invite')
  or (status = 'pending' and lower(email) = lower(auth.jwt () ->> 'email'))
);

-- stations
create policy stations_select on public.stations
for select to authenticated
using (
  private.is_active_org_member (organisation_id)
);

create policy stations_insert on public.stations
for insert to authenticated
with check (private.has_org_permission (organisation_id, 'stations.create'));

create policy stations_update on public.stations
for update to authenticated
using (private.has_org_permission (organisation_id, 'stations.update'))
with check (private.has_org_permission (organisation_id, 'stations.update'));

-- station members
create policy station_members_select on public.station_members
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy station_members_insert on public.station_members
for insert to authenticated
with check (private.has_org_permission (organisation_id, 'employees.update'));

-- station settings
create policy station_settings_select on public.station_settings
for select to authenticated
using (private.is_active_org_member (organisation_id));

-- audit logs (org scope)
create policy audit_logs_select on public.audit_logs
for select to authenticated
using (
  organisation_id is not null
  and private.is_active_org_member (organisation_id)
);

-- Prevent direct inserts to sensitive tables from clients (use RPCs / service role)
-- organisations: no insert policy (create_organisation only)
-- organisation_members: no insert for users except via invitation accept (definer)
-- platform_profiles: no policies for insert/update from authenticated (service role only)