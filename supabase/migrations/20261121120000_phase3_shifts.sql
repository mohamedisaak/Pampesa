-- Phase 3: Shifts, machine assignments, nozzle assignments, opening/handover readings.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.shift_status as enum (
  'draft',
  'open',
  'submitted',
  'under_review',
  'approved',
  'locked',
  'reopened',
  'cancelled'
);

create type public.shift_type as enum ('regular', 'relief', 'training');

create type public.assignment_status as enum ('active', 'ended', 'cancelled');

create type public.reading_type as enum (
  'opening',
  'handover',
  'closing',
  'price_boundary',
  'meter_replacement',
  'meter_correction'
);

-- ---------------------------------------------------------------------------
-- Shifts (one record per attendant)
-- ---------------------------------------------------------------------------
create table public.shifts (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete restrict,
  shift_number text not null,
  shift_type public.shift_type not null default 'regular',
  start_time timestamptz not null default now(),
  end_time timestamptz,
  status public.shift_status not null default 'open',
  opening_m_pesa_balance numeric(18, 2) not null default 0 check (opening_m_pesa_balance >= 0),
  closing_m_pesa_balance numeric(18, 2) check (closing_m_pesa_balance is null or closing_m_pesa_balance >= 0),
  opening_cash_balance numeric(18, 2) check (opening_cash_balance is null or opening_cash_balance >= 0),
  closing_cash_count numeric(18, 2) check (closing_cash_count is null or closing_cash_count >= 0),
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references auth.users (id),
  opened_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger shifts_set_updated_at
before update on public.shifts
for each row
execute function public.set_updated_at ();

create unique index shifts_station_shift_number_idx on public.shifts (station_id, shift_number);

create unique index shifts_one_open_per_employee_station_idx
on public.shifts (station_id, employee_id)
where status = 'open';

-- ---------------------------------------------------------------------------
-- Machine & nozzle assignments during a shift
-- ---------------------------------------------------------------------------
create table public.shift_machine_assignments (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  machine_id uuid not null references public.machines (id) on delete restrict,
  employee_id uuid not null references public.employees (id) on delete restrict,
  assignment_start timestamptz not null default now(),
  assignment_end timestamptz,
  status public.assignment_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger shift_machine_assignments_set_updated_at
before update on public.shift_machine_assignments
for each row
execute function public.set_updated_at ();

create table public.shift_nozzle_assignments (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  machine_id uuid not null references public.machines (id) on delete restrict,
  nozzle_id uuid not null references public.nozzles (id) on delete restrict,
  employee_id uuid not null references public.employees (id) on delete restrict,
  assignment_start timestamptz not null default now(),
  assignment_end timestamptz,
  opening_reading numeric(18, 3) not null check (opening_reading >= 0),
  closing_reading numeric(18, 3) check (closing_reading is null or closing_reading >= 0),
  status public.assignment_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger shift_nozzle_assignments_set_updated_at
before update on public.shift_nozzle_assignments
for each row
execute function public.set_updated_at ();

-- No overlapping active nozzle assignments (default: one attendant per nozzle)
alter table public.shift_nozzle_assignments
add constraint shift_nozzle_assignments_no_overlap
exclude using gist (
  nozzle_id with =,
  tstzrange (
    assignment_start,
    coalesce(assignment_end, 'infinity'::timestamptz),
    '[)'
  )
    with &&
)
where (status = 'active');

create table public.shift_readings (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  nozzle_id uuid references public.nozzles (id) on delete set null,
  shift_nozzle_assignment_id uuid references public.shift_nozzle_assignments (id) on delete set null,
  reading_type public.reading_type not null,
  reading_value numeric(18, 3) not null check (reading_value >= 0),
  recorded_at timestamptz not null default now(),
  recorded_by uuid references auth.users (id),
  source text not null default 'manual',
  notes text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Validation triggers
-- ---------------------------------------------------------------------------
create or replace function private.enforce_max_machine_attendants ()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if new.status <> 'active' or new.assignment_end is not null then
    return new;
  end if;

  select count(*) into v_count
  from public.shift_machine_assignments sma
  where sma.machine_id = new.machine_id
    and sma.status = 'active'
    and sma.assignment_end is null
    and sma.id is distinct from new.id;

  if v_count >= 2 then
    raise exception 'A machine cannot have more than two attendants at the same time';
  end if;

  return new;
end;
$$;

create trigger shift_machine_assignments_max_two
before insert or update on public.shift_machine_assignments
for each row
execute function private.enforce_max_machine_attendants ();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.next_shift_number (p_station_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq integer;
  v_code text;
begin
  select station_code into v_code from public.stations where id = p_station_id;
  select count(*) + 1 into v_seq
  from public.shifts
  where station_id = p_station_id
    and start_time::date = current_date;

  return upper(v_code) || '-' || to_char(current_date, 'YYYYMMDD') || '-' || lpad(v_seq::text, 3, '0');
end;
$$;

revoke all on function private.next_shift_number (uuid) from public;
grant execute on function private.next_shift_number (uuid) to authenticated, service_role;

create or replace function private.assert_shift_open (p_shift_id uuid)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts%rowtype;
begin
  select * into v_shift from public.shifts where id = p_shift_id;
  if not found then
    raise exception 'Shift not found';
  end if;
  if v_shift.status <> 'open' then
    raise exception 'Shift is not open';
  end if;
  return v_shift;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.open_attendant_shift (
  p_organisation_id uuid,
  p_station_id uuid,
  p_employee_id uuid,
  p_opening_m_pesa_balance numeric,
  p_opening_cash_balance numeric default null,
  p_shift_type public.shift_type default 'regular'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift_id uuid;
  v_number text;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'shifts.start') then
    raise exception 'Not authorised to start shifts';
  end if;

  if p_opening_m_pesa_balance < 0 then
    raise exception 'M-Pesa opening balance must be non-negative';
  end if;

  if not exists (
    select 1 from public.employee_station_assignments esa
    where esa.station_id = p_station_id and esa.employee_id = p_employee_id
  ) then
    raise exception 'Employee is not assigned to this station';
  end if;

  v_number := private.next_shift_number (p_station_id);

  insert into public.shifts (
    organisation_id,
    station_id,
    employee_id,
    shift_number,
    shift_type,
    opening_m_pesa_balance,
    opening_cash_balance,
    opened_by
  )
  values (
    p_organisation_id,
    p_station_id,
    p_employee_id,
    v_number,
    p_shift_type,
    p_opening_m_pesa_balance,
    p_opening_cash_balance,
    auth.uid ()
  )
  returning id into v_shift_id;

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id)
  values (p_organisation_id, p_station_id, auth.uid (), 'shift.opened', 'shift', v_shift_id::text);

  return v_shift_id;
end;
$$;

revoke all on function public.open_attendant_shift (uuid, uuid, uuid, numeric, numeric, public.shift_type) from public;
grant execute on function public.open_attendant_shift (uuid, uuid, uuid, numeric, numeric, public.shift_type) to authenticated;

create or replace function public.assign_shift_machine (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_machine_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'shifts.start') then
    raise exception 'Not authorised';
  end if;

  v_shift := private.assert_shift_open (p_shift_id);

  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  if not exists (
    select 1 from public.machines m
    where m.id = p_machine_id and m.station_id = v_shift.station_id
  ) then
    raise exception 'Machine not found at station';
  end if;

  insert into public.shift_machine_assignments (
    organisation_id, station_id, shift_id, machine_id, employee_id
  )
  values (
    v_shift.organisation_id, v_shift.station_id, v_shift.id, p_machine_id, v_shift.employee_id
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.assign_shift_machine (uuid, uuid, uuid) from public;
grant execute on function public.assign_shift_machine (uuid, uuid, uuid) to authenticated;

create or replace function public.assign_shift_nozzle (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_nozzle_id uuid,
  p_opening_reading numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_nozzle public.nozzles;
  v_assignment_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'shifts.start') then
    raise exception 'Not authorised';
  end if;

  v_shift := private.assert_shift_open (p_shift_id);

  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  if p_opening_reading < 0 then
    raise exception 'Opening reading must be non-negative';
  end if;

  select * into v_nozzle
  from public.nozzles
  where id = p_nozzle_id and station_id = v_shift.station_id;

  if not found then
    raise exception 'Nozzle not found';
  end if;

  if v_nozzle.fuel_product_id is null or v_nozzle.current_tank_id is null then
    raise exception 'Nozzle is not fully configured';
  end if;

  if not exists (
    select 1 from public.shift_machine_assignments sma
    where sma.shift_id = v_shift.id
      and sma.machine_id = v_nozzle.machine_id
      and sma.status = 'active'
      and sma.assignment_end is null
  ) then
    raise exception 'Assign the pump machine to this shift before allocating nozzles';
  end if;

  insert into public.shift_nozzle_assignments (
    organisation_id,
    station_id,
    shift_id,
    machine_id,
    nozzle_id,
    employee_id,
    opening_reading
  )
  values (
    v_shift.organisation_id,
    v_shift.station_id,
    v_shift.id,
    v_nozzle.machine_id,
    v_nozzle.id,
    v_shift.employee_id,
    p_opening_reading
  )
  returning id into v_assignment_id;

  insert into public.shift_readings (
    organisation_id,
    station_id,
    shift_id,
    nozzle_id,
    shift_nozzle_assignment_id,
    reading_type,
    reading_value,
    recorded_by
  )
  values (
    v_shift.organisation_id,
    v_shift.station_id,
    v_shift.id,
    v_nozzle.id,
    v_assignment_id,
    'opening',
    p_opening_reading,
    auth.uid ()
  );

  return v_assignment_id;
end;
$$;

revoke all on function public.assign_shift_nozzle (uuid, uuid, uuid, numeric) from public;
grant execute on function public.assign_shift_nozzle (uuid, uuid, uuid, numeric) to authenticated;

create or replace function public.handover_shift_nozzle (
  p_organisation_id uuid,
  p_assignment_id uuid,
  p_handover_reading numeric,
  p_to_shift_id uuid,
  p_to_opening_reading numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.shift_nozzle_assignments;
  v_to public.shifts;
  v_new_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'shifts.start') then
    raise exception 'Not authorised';
  end if;

  select * into v_from
  from public.shift_nozzle_assignments
  where id = p_assignment_id and organisation_id = p_organisation_id;

  if not found or v_from.status <> 'active' then
    raise exception 'Active nozzle assignment not found';
  end if;

  if p_handover_reading < v_from.opening_reading then
    raise exception 'Handover reading cannot be less than opening reading';
  end if;

  v_to := private.assert_shift_open (p_to_shift_id);

  if v_to.station_id <> v_from.station_id then
    raise exception 'Handover must stay on the same station';
  end if;

  if p_to_opening_reading <> p_handover_reading then
    raise exception 'Receiving shift opening reading must match handover reading';
  end if;

  update public.shift_nozzle_assignments
  set
    assignment_end = now(),
    closing_reading = p_handover_reading,
    status = 'ended',
    updated_at = now()
  where id = v_from.id;

  insert into public.shift_readings (
    organisation_id, station_id, shift_id, nozzle_id, shift_nozzle_assignment_id,
    reading_type, reading_value, recorded_by, notes
  )
  values (
    v_from.organisation_id, v_from.station_id, v_from.shift_id, v_from.nozzle_id, v_from.id,
    'handover', p_handover_reading, auth.uid (), 'Handed to shift ' || p_to_shift_id::text
  );

  if not exists (
    select 1 from public.shift_machine_assignments sma
    where sma.shift_id = v_to.id
      and sma.machine_id = v_from.machine_id
      and sma.status = 'active'
      and sma.assignment_end is null
  ) then
    perform public.assign_shift_machine (p_organisation_id, p_to_shift_id, v_from.machine_id);
  end if;

  v_new_id := public.assign_shift_nozzle (
    p_organisation_id, p_to_shift_id, v_from.nozzle_id, p_to_opening_reading
  );

  insert into public.shift_readings (
    organisation_id, station_id, shift_id, nozzle_id, shift_nozzle_assignment_id,
    reading_type, reading_value, recorded_by, notes
  )
  values (
    v_to.organisation_id, v_to.station_id, v_to.id, v_from.nozzle_id, v_new_id,
    'handover', p_to_opening_reading, auth.uid (), 'Received from assignment ' || v_from.id::text
  );

  return v_new_id;
end;
$$;

revoke all on function public.handover_shift_nozzle (uuid, uuid, numeric, uuid, numeric) from public;
grant execute on function public.handover_shift_nozzle (uuid, uuid, numeric, uuid, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.shifts enable row level security;
alter table public.shift_machine_assignments enable row level security;
alter table public.shift_nozzle_assignments enable row level security;
alter table public.shift_readings enable row level security;

create policy shifts_select on public.shifts
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_machine_assignments_select on public.shift_machine_assignments
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_nozzle_assignments_select on public.shift_nozzle_assignments
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_readings_select on public.shift_readings
for select to authenticated
using (private.is_active_org_member (organisation_id));