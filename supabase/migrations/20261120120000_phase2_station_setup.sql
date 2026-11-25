-- Phase 2: Station setup — employees, fuel products, tanks, machines, nozzles, prices.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.employee_status as enum ('active', 'inactive', 'terminated');
create type public.asset_status as enum ('active', 'inactive', 'maintenance', 'decommissioned');

-- ---------------------------------------------------------------------------
-- Fuel product catalog (platform-wide)
-- ---------------------------------------------------------------------------
create table public.fuel_products (
  id uuid primary key default gen_random_uuid (),
  product_code text not null unique,
  name text not null,
  unit text not null default 'L',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.fuel_products (product_code, name) values
  ('PETROL', 'Petrol'),
  ('DIESEL', 'Diesel');

-- ---------------------------------------------------------------------------
-- Employees
-- ---------------------------------------------------------------------------
create table public.employees (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  employee_number text not null,
  full_name text not null,
  phone text,
  email text,
  status public.employee_status not null default 'active',
  hire_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, employee_number)
);

create trigger employees_set_updated_at
before update on public.employees
for each row
execute function public.set_updated_at ();

create table public.employee_station_assignments (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  unique (station_id, employee_id)
);

create table public.employee_status_history (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  previous_status public.employee_status,
  new_status public.employee_status not null,
  changed_by uuid references auth.users (id),
  note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Station fuel products & price history
-- ---------------------------------------------------------------------------
create table public.station_fuel_products (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  fuel_product_id uuid not null references public.fuel_products (id),
  current_selling_price numeric(18, 4) not null check (current_selling_price >= 0),
  current_purchase_price numeric(18, 4) check (current_purchase_price is null or current_purchase_price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (station_id, fuel_product_id)
);

create trigger station_fuel_products_set_updated_at
before update on public.station_fuel_products
for each row
execute function public.set_updated_at ();

create table public.fuel_price_history (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  station_fuel_product_id uuid not null references public.station_fuel_products (id) on delete cascade,
  selling_price numeric(18, 4) not null,
  purchase_price numeric(18, 4),
  effective_at timestamptz not null default now(),
  changed_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Tanks, machines, nozzles
-- ---------------------------------------------------------------------------
create table public.tanks (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  tank_number text not null,
  fuel_product_id uuid not null references public.fuel_products (id),
  capacity_litres numeric(18, 3) not null check (capacity_litres > 0),
  status public.asset_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (station_id, tank_number)
);

create trigger tanks_set_updated_at
before update on public.tanks
for each row
execute function public.set_updated_at ();

create table public.machines (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  machine_number text not null,
  name text not null,
  nozzle_count smallint not null check (nozzle_count in (1, 2, 4)),
  status public.asset_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (station_id, machine_number)
);

create trigger machines_set_updated_at
before update on public.machines
for each row
execute function public.set_updated_at ();

create table public.nozzles (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  machine_id uuid not null references public.machines (id) on delete cascade,
  nozzle_number smallint not null check (nozzle_number between 1 and 4),
  fuel_product_id uuid references public.fuel_products (id),
  current_tank_id uuid references public.tanks (id),
  meter_precision smallint not null default 3 check (meter_precision between 0 and 6),
  status public.asset_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (machine_id, nozzle_number)
);

create trigger nozzles_set_updated_at
before update on public.nozzles
for each row
execute function public.set_updated_at ();

-- Nozzle count on machine must match active nozzle rows
create or replace function private.enforce_machine_nozzle_count ()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected smallint;
  v_actual bigint;
begin
  select m.nozzle_count into v_expected
  from public.machines m
  where m.id = coalesce(new.machine_id, old.machine_id);

  select count(*) into v_actual
  from public.nozzles n
  where n.machine_id = coalesce(new.machine_id, old.machine_id)
    and n.status = 'active';

  if tg_op = 'DELETE' then
    select count(*) into v_actual
    from public.nozzles n
    where n.machine_id = old.machine_id
      and n.status = 'active';
    v_expected := (select nozzle_count from public.machines where id = old.machine_id);
  end if;

  if v_actual > v_expected then
    raise exception 'Machine cannot have more than % active nozzles', v_expected;
  end if;

  return coalesce(new, old);
end;
$$;

create constraint trigger nozzles_enforce_machine_count
after insert or update or delete on public.nozzles
deferrable initially deferred
for each row
execute function private.enforce_machine_nozzle_count ();

-- Nozzle product must match connected tank product
create or replace function private.enforce_nozzle_tank_product_match ()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tank_product uuid;
begin
  if new.current_tank_id is null or new.fuel_product_id is null then
    return new;
  end if;

  select t.fuel_product_id into v_tank_product
  from public.tanks t
  where t.id = new.current_tank_id;

  if v_tank_product is distinct from new.fuel_product_id then
    raise exception 'Nozzle fuel product must match the connected tank product';
  end if;

  if new.current_tank_id is not null and new.station_id <> (select station_id from public.tanks where id = new.current_tank_id) then
    raise exception 'Tank must belong to the same station as the nozzle';
  end if;

  return new;
end;
$$;

create trigger nozzles_tank_product_match
before insert or update on public.nozzles
for each row
execute function private.enforce_nozzle_tank_product_match ();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_station (
  p_organisation_id uuid,
  p_name text,
  p_station_code text,
  p_address text default null,
  p_county text default null,
  p_town text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_station_id uuid;
  v_code text;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'stations.create') then
    raise exception 'Not authorised to create stations';
  end if;

  v_code := upper(trim(p_station_code));

  insert into public.stations (
    organisation_id, name, station_code, address, county, town
  )
  values (
  p_organisation_id, trim(p_name), v_code, nullif(trim(p_address), ''), nullif(trim(p_county), ''), nullif(trim(p_town), '')
  )
  returning id into v_station_id;

  insert into public.station_settings (organisation_id, station_id)
  values (p_organisation_id, v_station_id);

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id)
  values (p_organisation_id, v_station_id, auth.uid (), 'station.created', 'station', v_station_id::text);

  return v_station_id;
end;
$$;

revoke all on function public.create_station (uuid, text, text, text, text, text) from public;
grant execute on function public.create_station (uuid, text, text, text, text, text) to authenticated;

create or replace function public.create_employee (
  p_organisation_id uuid,
  p_employee_number text,
  p_full_name text,
  p_phone text default null,
  p_email text default null,
  p_hire_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'employees.create') then
    raise exception 'Not authorised to create employees';
  end if;

  insert into public.employees (
    organisation_id, employee_number, full_name, phone, email, hire_date
  )
  values (
    p_organisation_id,
    trim(p_employee_number),
    trim(p_full_name),
    nullif(trim(p_phone), ''),
    nullif(lower(trim(p_email)), ''),
    p_hire_date
  )
  returning id into v_id;

  insert into public.employee_status_history (
    organisation_id, employee_id, previous_status, new_status, changed_by, note
  )
  values (p_organisation_id, v_id, null, 'active', auth.uid (), 'Created');

  insert into public.audit_logs (organisation_id, actor_user_id, action, target_type, target_id)
  values (p_organisation_id, auth.uid (), 'employee.created', 'employee', v_id::text);

  return v_id;
end;
$$;

revoke all on function public.create_employee (uuid, text, text, text, text, date) from public;
grant execute on function public.create_employee (uuid, text, text, text, text, date) to authenticated;

create or replace function public.assign_employee_to_station (
  p_organisation_id uuid,
  p_station_id uuid,
  p_employee_id uuid,
  p_is_primary boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'employees.update') then
    raise exception 'Not authorised';
  end if;

  if not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  if not exists (
    select 1 from public.employees e
    where e.id = p_employee_id and e.organisation_id = p_organisation_id
  ) then
    raise exception 'Employee not found';
  end if;

  insert into public.employee_station_assignments (
    organisation_id, station_id, employee_id, is_primary
  )
  values (p_organisation_id, p_station_id, p_employee_id, p_is_primary)
  on conflict (station_id, employee_id) do update
    set is_primary = excluded.is_primary
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.assign_employee_to_station (uuid, uuid, uuid, boolean) from public;
grant execute on function public.assign_employee_to_station (uuid, uuid, uuid, boolean) to authenticated;

create or replace function public.upsert_station_fuel_product (
  p_organisation_id uuid,
  p_station_id uuid,
  p_fuel_product_id uuid,
  p_selling_price numeric,
  p_purchase_price numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_old_selling numeric;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised';
  end if;

  if p_selling_price < 0 then
    raise exception 'Selling price must be non-negative';
  end if;

  select id, current_selling_price into v_id, v_old_selling
  from public.station_fuel_products
  where station_id = p_station_id and fuel_product_id = p_fuel_product_id;

  if v_id is null then
    insert into public.station_fuel_products (
      organisation_id, station_id, fuel_product_id, current_selling_price, current_purchase_price
    )
    values (p_organisation_id, p_station_id, p_fuel_product_id, p_selling_price, p_purchase_price)
    returning id into v_id;

    insert into public.fuel_price_history (
      organisation_id, station_id, station_fuel_product_id, selling_price, purchase_price, changed_by
    )
    values (p_organisation_id, p_station_id, v_id, p_selling_price, p_purchase_price, auth.uid ());
  else
    update public.station_fuel_products
    set
      current_selling_price = p_selling_price,
      current_purchase_price = p_purchase_price,
      updated_at = now()
    where id = v_id;

    if v_old_selling is distinct from p_selling_price then
      insert into public.fuel_price_history (
        organisation_id, station_id, station_fuel_product_id, selling_price, purchase_price, changed_by
      )
      values (p_organisation_id, p_station_id, v_id, p_selling_price, p_purchase_price, auth.uid ());
    end if;
  end if;

  return v_id;
end;
$$;

revoke all on function public.upsert_station_fuel_product (uuid, uuid, uuid, numeric, numeric) from public;
grant execute on function public.upsert_station_fuel_product (uuid, uuid, uuid, numeric, numeric) to authenticated;

create or replace function public.create_tank (
  p_organisation_id uuid,
  p_station_id uuid,
  p_tank_number text,
  p_fuel_product_id uuid,
  p_capacity_litres numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'inventory.adjust') then
    raise exception 'Not authorised';
  end if;

  if p_capacity_litres <= 0 then
    raise exception 'Capacity must be positive';
  end if;

  insert into public.tanks (
    organisation_id, station_id, tank_number, fuel_product_id, capacity_litres
  )
  values (
    p_organisation_id, p_station_id, trim(p_tank_number), p_fuel_product_id, p_capacity_litres
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_tank (uuid, uuid, text, uuid, numeric) from public;
grant execute on function public.create_tank (uuid, uuid, text, uuid, numeric) to authenticated;

create or replace function public.create_machine (
  p_organisation_id uuid,
  p_station_id uuid,
  p_machine_number text,
  p_name text,
  p_nozzle_count smallint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_machine_id uuid;
  v_i smallint;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised';
  end if;

  if p_nozzle_count not in (1, 2, 4) then
    raise exception 'Nozzle count must be 1, 2, or 4';
  end if;

  insert into public.machines (
    organisation_id, station_id, machine_number, name, nozzle_count
  )
  values (
    p_organisation_id, p_station_id, trim(p_machine_number), trim(p_name), p_nozzle_count
  )
  returning id into v_machine_id;

  for v_i in 1..p_nozzle_count loop
    insert into public.nozzles (
      organisation_id, station_id, machine_id, nozzle_number
    )
    values (p_organisation_id, p_station_id, v_machine_id, v_i);
  end loop;

  return v_machine_id;
end;
$$;

revoke all on function public.create_machine (uuid, uuid, text, text, smallint) from public;
grant execute on function public.create_machine (uuid, uuid, text, text, smallint) to authenticated;

create or replace function public.configure_nozzle (
  p_organisation_id uuid,
  p_nozzle_id uuid,
  p_fuel_product_id uuid,
  p_tank_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nozzle public.nozzles%rowtype;
  v_tank public.tanks%rowtype;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised';
  end if;

  select * into v_nozzle
  from public.nozzles
  where id = p_nozzle_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Nozzle not found';
  end if;

  select * into v_tank
  from public.tanks
  where id = p_tank_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Tank not found';
  end if;

  if v_tank.station_id <> v_nozzle.station_id then
    raise exception 'Tank must be at the same station';
  end if;

  if v_tank.fuel_product_id <> p_fuel_product_id then
    raise exception 'Tank product does not match nozzle product';
  end if;

  if not exists (
    select 1 from public.station_fuel_products sfp
    where sfp.station_id = v_nozzle.station_id
      and sfp.fuel_product_id = p_fuel_product_id
      and sfp.active
  ) then
    raise exception 'Fuel product is not enabled for this station';
  end if;

  update public.nozzles
  set fuel_product_id = p_fuel_product_id, current_tank_id = p_tank_id, updated_at = now()
  where id = p_nozzle_id;
end;
$$;

revoke all on function public.configure_nozzle (uuid, uuid, uuid, uuid) from public;
grant execute on function public.configure_nozzle (uuid, uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.fuel_products enable row level security;
alter table public.employees enable row level security;
alter table public.employee_station_assignments enable row level security;
alter table public.employee_status_history enable row level security;
alter table public.station_fuel_products enable row level security;
alter table public.fuel_price_history enable row level security;
alter table public.tanks enable row level security;
alter table public.machines enable row level security;
alter table public.nozzles enable row level security;

create policy fuel_products_select on public.fuel_products
for select to authenticated using (active = true);

create policy employees_select on public.employees
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy employee_station_assignments_select on public.employee_station_assignments
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy employee_status_history_select on public.employee_status_history
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy station_fuel_products_select on public.station_fuel_products
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy fuel_price_history_select on public.fuel_price_history
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy tanks_select on public.tanks
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy machines_select on public.machines
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy nozzles_select on public.nozzles
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy station_settings_update on public.station_settings
for update to authenticated
using (private.has_org_permission (organisation_id, 'stations.update'))
with check (private.has_org_permission (organisation_id, 'stations.update'));