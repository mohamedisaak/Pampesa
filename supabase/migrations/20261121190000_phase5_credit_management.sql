-- Phase 5: Credit customers, receivables ledger, credit sales, payments, statements.

create type public.customer_credit_status as enum ('pending', 'approved', 'suspended', 'closed');
create type public.customer_ledger_entry_type as enum ('credit_sale', 'payment');
create type public.customer_payment_method as enum ('cash', 'm_pesa', 'other');

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid references public.stations (id) on delete set null,
  customer_number text not null,
  name text not null,
  business_name text,
  phone text,
  vehicle_registration text,
  credit_status public.customer_credit_status not null default 'pending',
  credit_limit numeric(18, 2) not null default 0 check (credit_limit >= 0),
  payment_terms text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, customer_number)
);

create trigger customers_set_updated_at
before update on public.customers
for each row
execute function public.set_updated_at ();

-- ---------------------------------------------------------------------------
-- Credit sales (authoritative sale record)
-- ---------------------------------------------------------------------------
create table public.credit_sales (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  shift_id uuid not null references public.shifts (id) on delete restrict,
  employee_id uuid not null references public.employees (id) on delete restrict,
  nozzle_id uuid references public.nozzles (id) on delete set null,
  fuel_product_id uuid not null references public.fuel_products (id),
  litres numeric(18, 3) not null check (litres > 0),
  unit_price numeric(18, 4) not null check (unit_price >= 0),
  amount numeric(18, 2) not null check (amount > 0),
  vehicle_registration text,
  reference text,
  created_at timestamptz not null default now()
);

create table public.customer_payments (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  amount numeric(18, 2) not null check (amount > 0),
  payment_method public.customer_payment_method not null,
  note text,
  recorded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.customer_ledger_entries (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  entry_type public.customer_ledger_entry_type not null,
  amount numeric(18, 2) not null check (amount > 0),
  credit_sale_id uuid references public.credit_sales (id) on delete set null,
  customer_payment_id uuid references public.customer_payments (id) on delete set null,
  shift_id uuid references public.shifts (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint customer_ledger_entries_source_check check (
    (entry_type = 'credit_sale' and credit_sale_id is not null)
    or (entry_type = 'payment' and customer_payment_id is not null)
  )
);

alter table public.shift_credit_sales
add column customer_id uuid references public.customers (id) on delete set null,
add column credit_sale_id uuid references public.credit_sales (id) on delete set null,
add column employee_id uuid references public.employees (id) on delete set null;

create or replace view public.customer_balances as
select
  c.id as customer_id,
  c.organisation_id,
  coalesce(
    sum(case when e.entry_type = 'credit_sale' then e.amount else -e.amount end),
    0
  )::numeric(18, 2) as balance
from public.customers c
left join public.customer_ledger_entries e on e.customer_id = c.id
group by c.id, c.organisation_id;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.customer_outstanding (p_customer_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select balance
      from public.customer_balances
      where customer_id = p_customer_id
    ),
    0
  );
$$;

revoke all on function private.customer_outstanding (uuid) from public;
grant execute on function private.customer_outstanding (uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_customer (
  p_organisation_id uuid,
  p_name text,
  p_customer_number text default null,
  p_station_id uuid default null,
  p_business_name text default null,
  p_phone text default null,
  p_vehicle_registration text default null,
  p_credit_limit numeric default 0,
  p_payment_terms text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_number text;
  v_seq integer;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'credit.create') then
    raise exception 'Not authorised';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Customer name is required';
  end if;
  if p_credit_limit is null or p_credit_limit < 0 then
    raise exception 'Credit limit must be non-negative';
  end if;

  if p_station_id is not null and not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  v_number := nullif(trim(p_customer_number), '');
  if v_number is null then
    select count(*) + 1 into v_seq from public.customers where organisation_id = p_organisation_id;
    v_number := 'C' || lpad(v_seq::text, 5, '0');
  end if;

  insert into public.customers (
    organisation_id, station_id, customer_number, name, business_name, phone,
    vehicle_registration, credit_limit, payment_terms
  )
  values (
    p_organisation_id, p_station_id, v_number, trim(p_name),
    nullif(trim(p_business_name), ''), nullif(trim(p_phone), ''),
    nullif(trim(p_vehicle_registration), ''), p_credit_limit,
    nullif(trim(p_payment_terms), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_customer (uuid, text, text, uuid, text, text, text, numeric, text) from public;
grant execute on function public.create_customer (uuid, text, text, uuid, text, text, text, numeric, text) to authenticated;

create or replace function public.set_customer_credit_status (
  p_organisation_id uuid,
  p_customer_id uuid,
  p_status public.customer_credit_status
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
  if not private.has_org_permission (p_organisation_id, 'credit.approve') then
    raise exception 'Not authorised to approve credit';
  end if;

  update public.customers
  set credit_status = p_status, updated_at = now()
  where id = p_customer_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Customer not found';
  end if;
end;
$$;

revoke all on function public.set_customer_credit_status (uuid, uuid, public.customer_credit_status) from public;
grant execute on function public.set_customer_credit_status (uuid, uuid, public.customer_credit_status) to authenticated;

create or replace function public.record_customer_credit_sale (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_customer_id uuid,
  p_fuel_product_id uuid,
  p_litres numeric,
  p_unit_price numeric default null,
  p_nozzle_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_customer public.customers;
  v_price numeric;
  v_amount numeric;
  v_outstanding numeric;
  v_credit_sale_id uuid;
  v_shift_credit_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'credit.create') then
    raise exception 'Not authorised';
  end if;
  if p_litres is null or p_litres <= 0 then
    raise exception 'Litres must be positive';
  end if;

  v_shift := private.assert_shift_open (p_shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  select * into v_customer
  from public.customers
  where id = p_customer_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Customer not found';
  end if;
  if v_customer.credit_status <> 'approved' then
    raise exception 'Customer is not approved for credit';
  end if;

  if p_unit_price is not null then
    v_price := p_unit_price;
  else
    select sfp.current_selling_price into v_price
    from public.station_fuel_products sfp
    where sfp.station_id = v_shift.station_id
      and sfp.fuel_product_id = p_fuel_product_id
      and sfp.active;
    if v_price is null then
      raise exception 'Set a selling price for this fuel at the station';
    end if;
  end if;

  v_amount := round(p_litres * v_price, 2);
  v_outstanding := private.customer_outstanding (p_customer_id);
  if v_customer.credit_limit > 0 and v_outstanding + v_amount > v_customer.credit_limit then
    raise exception 'Credit limit exceeded (balance %, limit %)', v_outstanding, v_customer.credit_limit;
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  insert into public.credit_sales (
    organisation_id, station_id, customer_id, shift_id, employee_id, nozzle_id,
    fuel_product_id, litres, unit_price, amount,
    vehicle_registration
  )
  values (
    v_shift.organisation_id, v_shift.station_id, p_customer_id, v_shift.id, v_shift.employee_id,
    p_nozzle_id, p_fuel_product_id, p_litres, v_price, v_amount, v_customer.vehicle_registration
  )
  returning id into v_credit_sale_id;

  insert into public.shift_credit_sales (
    organisation_id, station_id, shift_id, amount, litres,
    customer_id, credit_sale_id, employee_id, customer_label
  )
  values (
    v_shift.organisation_id, v_shift.station_id, v_shift.id, v_amount, p_litres,
    p_customer_id, v_credit_sale_id, v_shift.employee_id, v_customer.name
  )
  returning id into v_shift_credit_id;

  insert into public.customer_ledger_entries (
    organisation_id, customer_id, entry_type, amount,
    credit_sale_id, shift_id, employee_id
  )
  values (
    p_organisation_id, p_customer_id, 'credit_sale', v_amount,
    v_credit_sale_id, v_shift.id, v_shift.employee_id
  );

  return v_credit_sale_id;
end;
$$;

revoke all on function public.record_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, uuid) from public;
grant execute on function public.record_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, uuid) to authenticated;

create or replace function public.record_customer_payment (
  p_organisation_id uuid,
  p_customer_id uuid,
  p_amount numeric,
  p_payment_method public.customer_payment_method default 'cash',
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'credit.record_payment') then
    raise exception 'Not authorised';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  if not exists (
    select 1 from public.customers
    where id = p_customer_id and organisation_id = p_organisation_id
  ) then
    raise exception 'Customer not found';
  end if;

  insert into public.customer_payments (
    organisation_id, customer_id, amount, payment_method, note, recorded_by
  )
  values (
    p_organisation_id, p_customer_id, p_amount, p_payment_method,
    nullif(trim(p_note), ''), auth.uid ()
  )
  returning id into v_payment_id;

  insert into public.customer_ledger_entries (
    organisation_id, customer_id, entry_type, amount, customer_payment_id
  )
  values (
    p_organisation_id, p_customer_id, 'payment', p_amount, v_payment_id
  );

  return v_payment_id;
end;
$$;

revoke all on function public.record_customer_payment (uuid, uuid, numeric, public.customer_payment_method, text) from public;
grant execute on function public.record_customer_payment (uuid, uuid, numeric, public.customer_payment_method, text) to authenticated;

-- Legacy free-text shift credit must use an approved customer (redirect managers to record_customer_credit_sale).
create or replace function public.record_shift_credit (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_amount numeric,
  p_litres numeric,
  p_customer_label text default null,
  p_client_mutation_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Use an approved credit customer and record credit from the shift screen';
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.credit_sales enable row level security;
alter table public.customer_payments enable row level security;
alter table public.customer_ledger_entries enable row level security;

create policy customers_select on public.customers
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy credit_sales_select on public.credit_sales
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy customer_payments_select on public.customer_payments
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy customer_ledger_entries_select on public.customer_ledger_entries
for select to authenticated
using (private.is_active_org_member (organisation_id));

grant select on public.customer_balances to authenticated;