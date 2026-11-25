-- Station money locations: cash, M-Pesa tills, and bank accounts + transfers between them.

create type public.money_location_kind as enum ('cash', 'mpesa_till', 'bank');

create type public.money_transfer_kind as enum ('manual', 'opening_balance', 'shift_close');

create table public.station_money_locations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  kind public.money_location_kind not null,
  label text not null,
  till_number text,
  bank_name text,
  account_number text,
  machine_id uuid references public.machines (id) on delete set null,
  auto_settles_to_bank boolean not null default false,
  auto_settle_bank_location_id uuid references public.station_money_locations (id) on delete set null,
  balance_kes numeric(18, 2) not null default 0 check (balance_kes >= 0),
  is_default_cash boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint station_money_locations_kind_fields check (
    (kind = 'cash' and till_number is null and bank_name is null and account_number is null and not auto_settles_to_bank)
    or (kind = 'mpesa_till' and till_number is not null and bank_name is null and account_number is null)
    or (kind = 'bank' and bank_name is not null and till_number is null)
  ),
  constraint station_money_locations_auto_settle check (
    (kind = 'mpesa_till' and auto_settles_to_bank = false)
    or (kind = 'mpesa_till' and auto_settles_to_bank = true and auto_settle_bank_location_id is not null)
    or (kind <> 'mpesa_till' and auto_settles_to_bank = false and auto_settle_bank_location_id is null)
  )
);

create unique index station_money_locations_one_cash
  on public.station_money_locations (station_id)
  where kind = 'cash' and is_default_cash and active;

create unique index station_money_locations_till_number
  on public.station_money_locations (station_id, till_number)
  where kind = 'mpesa_till' and active and till_number is not null;

create index station_money_locations_station_idx on public.station_money_locations (station_id);

create trigger station_money_locations_set_updated_at
before update on public.station_money_locations
for each row execute function public.set_updated_at();

create table public.money_location_transfers (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  from_location_id uuid not null references public.station_money_locations (id) on delete restrict,
  to_location_id uuid not null references public.station_money_locations (id) on delete restrict,
  amount_kes numeric(18, 2) not null check (amount_kes > 0),
  transfer_kind public.money_transfer_kind not null default 'manual',
  shift_id uuid references public.shifts (id) on delete set null,
  note text,
  recorded_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint money_location_transfers_distinct check (from_location_id <> to_location_id)
);

create index money_location_transfers_station_idx on public.money_location_transfers (station_id, created_at desc);

alter table public.stations
add column if not exists money_locations_configured_at timestamptz;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.assert_money_location (
  p_organisation_id uuid,
  p_station_id uuid,
  p_location_id uuid
)
returns public.station_money_locations
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row public.station_money_locations;
begin
  select * into v_row
  from public.station_money_locations
  where id = p_location_id
    and station_id = p_station_id
    and organisation_id = p_organisation_id
    and active;

  if not found then
    raise exception 'Money location not found';
  end if;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seed default cash when a station is created (patch create_station)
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

  insert into public.station_money_locations (
    organisation_id, station_id, kind, label, is_default_cash
  )
  values (p_organisation_id, v_station_id, 'cash', 'Station cash', true);

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id)
  values (p_organisation_id, v_station_id, auth.uid (), 'station.created', 'station', v_station_id::text);

  return v_station_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Opening wizard: register tills, banks, opening balances
-- ---------------------------------------------------------------------------
create or replace function public.save_station_money_locations (
  p_organisation_id uuid,
  p_station_id uuid,
  p_cash_opening_balance_kes numeric default 0,
  p_mpesa_tills jsonb default '[]'::jsonb,
  p_banks jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cash_id uuid;
  v_till jsonb;
  v_bank jsonb;
  v_bank_id uuid;
  v_till_id uuid;
  v_machine_id uuid;
  v_auto_settle_bank_id uuid;
  v_bank_ids jsonb := '{}'::jsonb;
  v_opening numeric;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised';
  end if;

  if not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  if coalesce(p_cash_opening_balance_kes, 0) < 0 then
    raise exception 'Cash opening balance must be non-negative';
  end if;

  select id into v_cash_id
  from public.station_money_locations
  where station_id = p_station_id and kind = 'cash' and is_default_cash and active
  limit 1;

  if v_cash_id is null then
    insert into public.station_money_locations (
      organisation_id, station_id, kind, label, is_default_cash, balance_kes
    )
    values (p_organisation_id, p_station_id, 'cash', 'Station cash', true, coalesce(p_cash_opening_balance_kes, 0))
    returning id into v_cash_id;
  else
    update public.station_money_locations
    set balance_kes = coalesce(p_cash_opening_balance_kes, 0), updated_at = now()
    where id = v_cash_id;
  end if;

  -- Soft-deactivate prior tills/banks so wizard can re-save during setup
  update public.station_money_locations
  set active = false, updated_at = now()
  where station_id = p_station_id and kind in ('mpesa_till', 'bank') and active;

  for v_bank in select * from jsonb_array_elements(coalesce(p_banks, '[]'::jsonb))
  loop
    v_opening := coalesce((v_bank ->> 'opening_balance_kes')::numeric, 0);
    if v_opening < 0 then
      raise exception 'Bank opening balance must be non-negative';
    end if;

    insert into public.station_money_locations (
      organisation_id,
      station_id,
      kind,
      label,
      bank_name,
      account_number,
      balance_kes
    )
    values (
      p_organisation_id,
      p_station_id,
      'bank',
      coalesce(nullif(trim(v_bank ->> 'label'), ''), nullif(trim(v_bank ->> 'bank_name'), ''), 'Bank account'),
      nullif(trim(v_bank ->> 'bank_name'), ''),
      nullif(trim(v_bank ->> 'account_number'), ''),
      v_opening
    )
    returning id into v_bank_id;

    v_bank_ids := v_bank_ids || jsonb_build_object(trim(v_bank ->> 'client_key'), v_bank_id::text);
  end loop;

  for v_till in select * from jsonb_array_elements(coalesce(p_mpesa_tills, '[]'::jsonb))
  loop
    v_opening := coalesce((v_till ->> 'opening_balance_kes')::numeric, 0);
    if v_opening < 0 then
      raise exception 'Till opening balance must be non-negative';
    end if;

    if nullif(trim(v_till ->> 'till_number'), '') is null then
      raise exception 'M-Pesa till number is required';
    end if;

    v_machine_id := nullif(v_till ->> 'machine_id', '')::uuid;
    if v_machine_id is not null and not exists (
      select 1 from public.machines m
      where m.id = v_machine_id and m.station_id = p_station_id and m.organisation_id = p_organisation_id
    ) then
      raise exception 'Machine not found for till';
    end if;

    v_auto_settle_bank_id := null;
    if coalesce((v_till ->> 'auto_settles_to_bank')::boolean, false) then
      v_auto_settle_bank_id := nullif(v_till ->> 'auto_settle_bank_location_id', '')::uuid;
      if v_auto_settle_bank_id is null then
        v_auto_settle_bank_id := (v_bank_ids ->> trim(v_till ->> 'auto_settle_bank_client_key'))::uuid;
      end if;
      if v_auto_settle_bank_id is null then
        raise exception 'Choose which bank receives automatic M-Pesa settlements for till %', v_till ->> 'till_number';
      end if;
      perform private.assert_money_location (p_organisation_id, p_station_id, v_auto_settle_bank_id);
    end if;

    insert into public.station_money_locations (
      organisation_id,
      station_id,
      kind,
      label,
      till_number,
      machine_id,
      auto_settles_to_bank,
      auto_settle_bank_location_id,
      balance_kes
    )
    values (
      p_organisation_id,
      p_station_id,
      'mpesa_till',
      coalesce(nullif(trim(v_till ->> 'label'), ''), 'M-Pesa till ' || trim(v_till ->> 'till_number')),
      trim(v_till ->> 'till_number'),
      v_machine_id,
      coalesce((v_till ->> 'auto_settles_to_bank')::boolean, false),
      v_auto_settle_bank_id,
      v_opening
    )
    returning id into v_till_id;
  end loop;

  update public.stations
  set money_locations_configured_at = coalesce(money_locations_configured_at, now()), updated_at = now()
  where id = p_station_id and organisation_id = p_organisation_id;

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id, metadata)
  values (
    p_organisation_id,
    p_station_id,
    auth.uid (),
    'station.money_locations_saved',
    'station',
    p_station_id::text,
    jsonb_build_object(
      'cash_opening_balance_kes', coalesce(p_cash_opening_balance_kes, 0),
      'mpesa_till_count', jsonb_array_length(coalesce(p_mpesa_tills, '[]'::jsonb)),
      'bank_count', jsonb_array_length(coalesce(p_banks, '[]'::jsonb))
    )
  );
end;
$$;

revoke all on function public.save_station_money_locations (uuid, uuid, numeric, jsonb, jsonb) from public;
grant execute on function public.save_station_money_locations (uuid, uuid, numeric, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Move money between locations (cash ↔ till ↔ bank)
-- ---------------------------------------------------------------------------
create or replace function public.record_money_location_transfer (
  p_organisation_id uuid,
  p_station_id uuid,
  p_from_location_id uuid,
  p_to_location_id uuid,
  p_amount_kes numeric,
  p_note text default null,
  p_shift_id uuid default null,
  p_allow_auto_settle_override boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.station_money_locations;
  v_to public.station_money_locations;
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'tills.record_movement')
     and not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised to record money movements';
  end if;

  if p_amount_kes is null or p_amount_kes <= 0 then
    raise exception 'Amount must be positive';
  end if;

  v_from := private.assert_money_location (p_organisation_id, p_station_id, p_from_location_id);
  v_to := private.assert_money_location (p_organisation_id, p_station_id, p_to_location_id);

  if v_from.kind = 'mpesa_till' and v_from.auto_settles_to_bank and not p_allow_auto_settle_override then
    if v_to.kind = 'bank' or v_to.id = v_from.auto_settle_bank_location_id then
      raise exception 'This M-Pesa till is set to settle automatically to the bank via Safaricom — use an override only when you moved funds manually';
    end if;
  end if;

  if v_from.balance_kes < p_amount_kes then
    raise exception 'Insufficient balance in % (KES %)', v_from.label, v_from.balance_kes;
  end if;

  update public.station_money_locations
  set balance_kes = balance_kes - p_amount_kes, updated_at = now()
  where id = v_from.id;

  update public.station_money_locations
  set balance_kes = balance_kes + p_amount_kes, updated_at = now()
  where id = v_to.id;

  insert into public.money_location_transfers (
    organisation_id,
    station_id,
    from_location_id,
    to_location_id,
    amount_kes,
    transfer_kind,
    shift_id,
    note,
    recorded_by
  )
  values (
    p_organisation_id,
    p_station_id,
    v_from.id,
    v_to.id,
    p_amount_kes,
    'manual',
    p_shift_id,
    nullif(trim(p_note), ''),
    auth.uid ()
  )
  returning id into v_id;

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id, metadata)
  values (
    p_organisation_id,
    p_station_id,
    auth.uid (),
    'money_location.transfer',
    'money_location_transfer',
    v_id::text,
    jsonb_build_object(
      'from', v_from.label,
      'to', v_to.label,
      'amount_kes', p_amount_kes
    )
  );

  return v_id;
end;
$$;

revoke all on function public.record_money_location_transfer (uuid, uuid, uuid, uuid, numeric, text, uuid, boolean) from public;
grant execute on function public.record_money_location_transfer (uuid, uuid, uuid, uuid, numeric, text, uuid, boolean) to authenticated;

-- Require money locations before finishing opening wizard
create or replace function public.record_station_opening_balances (
  p_organisation_id uuid,
  p_station_id uuid,
  p_supplier_debt_kes numeric default 0,
  p_customer_debt_kes numeric default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised';
  end if;

  if not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  if not exists (
    select 1 from public.tanks t
    where t.station_id = p_station_id and t.organisation_id = p_organisation_id
  ) then
    raise exception 'Add at least one tank with opening stock before finishing setup';
  end if;

  if not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.money_locations_configured_at is not null
  ) then
    raise exception 'Set up cash, M-Pesa tills, and bank accounts before finishing';
  end if;

  if coalesce(p_supplier_debt_kes, 0) < 0 or coalesce(p_customer_debt_kes, 0) < 0 then
    raise exception 'Debt amounts must be non-negative';
  end if;

  update public.stations
  set
    opening_supplier_debt_kes = coalesce(p_supplier_debt_kes, 0),
    opening_customer_debt_kes = coalesce(p_customer_debt_kes, 0),
    opening_balances_recorded_at = coalesce(opening_balances_recorded_at, now()),
    updated_at = now()
  where id = p_station_id and organisation_id = p_organisation_id;

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id, metadata)
  values (
    p_organisation_id,
    p_station_id,
    auth.uid (),
    'station.opening_balances_recorded',
    'station',
    p_station_id::text,
    jsonb_build_object(
      'opening_supplier_debt_kes', coalesce(p_supplier_debt_kes, 0),
      'opening_customer_debt_kes', coalesce(p_customer_debt_kes, 0)
    )
  );
end;
$$;

-- Backfill default cash + mark configured for existing stations
insert into public.station_money_locations (organisation_id, station_id, kind, label, is_default_cash)
select s.organisation_id, s.id, 'cash', 'Station cash', true
from public.stations s
where not exists (
  select 1 from public.station_money_locations m
  where m.station_id = s.id and m.kind = 'cash' and m.is_default_cash
);

update public.stations s
set money_locations_configured_at = coalesce(s.money_locations_configured_at, s.opening_balances_recorded_at, s.created_at)
where s.money_locations_configured_at is null
  and exists (
    select 1 from public.station_money_locations m where m.station_id = s.id and m.kind = 'cash'
  );

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.station_money_locations enable row level security;
alter table public.money_location_transfers enable row level security;

create policy station_money_locations_select on public.station_money_locations
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy money_location_transfers_select on public.money_location_transfers
for select to authenticated
using (private.is_active_org_member (organisation_id));