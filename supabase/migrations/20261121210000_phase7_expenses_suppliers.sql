-- Phase 7: Suppliers, expense categories, and expense workflow.

create type public.expense_status as enum ('pending', 'approved', 'rejected', 'paid');
create type public.expense_payment_method as enum ('cash', 'm_pesa', 'bank', 'other');

-- ---------------------------------------------------------------------------
-- Suppliers
-- ---------------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  supplier_number text not null,
  name text not null,
  business_name text,
  phone text,
  email text,
  kra_pin text,
  is_fuel_supplier boolean not null default false,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, supplier_number)
);

create trigger suppliers_set_updated_at
before update on public.suppliers
for each row
execute function public.set_updated_at ();

-- ---------------------------------------------------------------------------
-- Expense categories (per organisation)
-- ---------------------------------------------------------------------------
create table public.expense_categories (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  code text not null,
  name text not null,
  created_at timestamptz not null default now(),
  unique (organisation_id, code)
);

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table public.expenses (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid references public.stations (id) on delete set null,
  supplier_id uuid references public.suppliers (id) on delete set null,
  category_id uuid references public.expense_categories (id) on delete set null,
  title text not null,
  description text,
  amount numeric(18, 2) not null check (amount > 0),
  expense_date date not null default (timezone ('utc', now()))::date,
  status public.expense_status not null default 'pending',
  payment_method public.expense_payment_method,
  receipt_reference text,
  rejection_reason text,
  tank_movement_id uuid references public.tank_movements (id) on delete set null,
  created_by uuid references auth.users (id),
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger expenses_set_updated_at
before update on public.expenses
for each row
execute function public.set_updated_at ();

create index expenses_org_status_date_idx on public.expenses (organisation_id, status, expense_date desc);

alter table public.tank_movements
add column supplier_id uuid references public.suppliers (id) on delete set null;

-- ---------------------------------------------------------------------------
-- RPCs — suppliers
-- ---------------------------------------------------------------------------
create or replace function public.create_supplier (
  p_organisation_id uuid,
  p_name text,
  p_supplier_number text default null,
  p_business_name text default null,
  p_phone text default null,
  p_email text default null,
  p_kra_pin text default null,
  p_is_fuel_supplier boolean default false,
  p_notes text default null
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
  if not private.has_org_permission (p_organisation_id, 'expenses.create') then
    raise exception 'Not authorised';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Supplier name is required';
  end if;

  v_number := nullif(trim(p_supplier_number), '');
  if v_number is null then
    select count(*) + 1 into v_seq from public.suppliers where organisation_id = p_organisation_id;
    v_number := 'S' || lpad(v_seq::text, 5, '0');
  end if;

  insert into public.suppliers (
    organisation_id, supplier_number, name, business_name, phone, email, kra_pin,
    is_fuel_supplier, notes
  )
  values (
    p_organisation_id, v_number, trim(p_name),
    nullif(trim(p_business_name), ''), nullif(trim(p_phone), ''), nullif(trim(p_email), ''),
    nullif(trim(p_kra_pin), ''), coalesce(p_is_fuel_supplier, false),
    nullif(trim(p_notes), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_supplier (uuid, text, text, text, text, text, text, boolean, text) from public;
grant execute on function public.create_supplier (uuid, text, text, text, text, text, text, boolean, text) to authenticated;

create or replace function public.set_supplier_active (
  p_organisation_id uuid,
  p_supplier_id uuid,
  p_active boolean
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
  if not private.has_org_permission (p_organisation_id, 'expenses.create') then
    raise exception 'Not authorised';
  end if;

  update public.suppliers
  set active = p_active, updated_at = now()
  where id = p_supplier_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Supplier not found';
  end if;
end;
$$;

revoke all on function public.set_supplier_active (uuid, uuid, boolean) from public;
grant execute on function public.set_supplier_active (uuid, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- RPCs — categories & expenses
-- ---------------------------------------------------------------------------
create or replace function public.create_expense_category (
  p_organisation_id uuid,
  p_name text,
  p_code text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_code text;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'expenses.create') then
    raise exception 'Not authorised';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Category name is required';
  end if;

  v_code := upper(regexp_replace(coalesce(nullif(trim(p_code), ''), trim(p_name)), '\s+', '_', 'g'));
  if length(v_code) > 30 then
    v_code := left(v_code, 30);
  end if;

  insert into public.expense_categories (organisation_id, code, name)
  values (p_organisation_id, v_code, trim(p_name))
  on conflict (organisation_id, code) do update set name = excluded.name
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_expense_category (uuid, text, text) from public;
grant execute on function public.create_expense_category (uuid, text, text) to authenticated;

create or replace function public.record_expense (
  p_organisation_id uuid,
  p_title text,
  p_amount numeric,
  p_station_id uuid default null,
  p_supplier_id uuid default null,
  p_category_id uuid default null,
  p_expense_date date default null,
  p_description text default null,
  p_receipt_reference text default null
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
  if not private.has_org_permission (p_organisation_id, 'expenses.create') then
    raise exception 'Not authorised';
  end if;
  if nullif(trim(p_title), '') is null then
    raise exception 'Title is required';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  if p_station_id is not null and not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  if p_supplier_id is not null and not exists (
    select 1 from public.suppliers s
    where s.id = p_supplier_id and s.organisation_id = p_organisation_id and s.active
  ) then
    raise exception 'Supplier not found';
  end if;

  if p_category_id is not null and not exists (
    select 1 from public.expense_categories c
    where c.id = p_category_id and c.organisation_id = p_organisation_id
  ) then
    raise exception 'Category not found';
  end if;

  insert into public.expenses (
    organisation_id, station_id, supplier_id, category_id, title, description,
    amount, expense_date, receipt_reference, created_by, status
  )
  values (
    p_organisation_id, p_station_id, p_supplier_id, p_category_id, trim(p_title),
    nullif(trim(p_description), ''), p_amount,
    coalesce(p_expense_date, (timezone ('utc', now()))::date),
    nullif(trim(p_receipt_reference), ''), auth.uid (), 'pending'
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_expense (uuid, text, numeric, uuid, uuid, uuid, date, text, text) from public;
grant execute on function public.record_expense (uuid, text, numeric, uuid, uuid, uuid, date, text, text) to authenticated;

create or replace function public.approve_expense (
  p_organisation_id uuid,
  p_expense_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense public.expenses%rowtype;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'expenses.approve') then
    raise exception 'Not authorised';
  end if;

  select * into v_expense
  from public.expenses
  where id = p_expense_id and organisation_id = p_organisation_id
  for update;

  if not found then
    raise exception 'Expense not found';
  end if;
  if v_expense.status <> 'pending' then
    raise exception 'Only pending expenses can be approved';
  end if;

  update public.expenses
  set
    status = 'approved',
    approved_by = auth.uid (),
    approved_at = now(),
    rejection_reason = null,
    updated_at = now()
  where id = p_expense_id;
end;
$$;

revoke all on function public.approve_expense (uuid, uuid) from public;
grant execute on function public.approve_expense (uuid, uuid) to authenticated;

create or replace function public.reject_expense (
  p_organisation_id uuid,
  p_expense_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense public.expenses%rowtype;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'expenses.approve') then
    raise exception 'Not authorised';
  end if;

  select * into v_expense
  from public.expenses
  where id = p_expense_id and organisation_id = p_organisation_id
  for update;

  if not found then
    raise exception 'Expense not found';
  end if;
  if v_expense.status <> 'pending' then
    raise exception 'Only pending expenses can be rejected';
  end if;

  update public.expenses
  set
    status = 'rejected',
    rejection_reason = nullif(trim(p_reason), ''),
    approved_by = auth.uid (),
    approved_at = now(),
    updated_at = now()
  where id = p_expense_id;
end;
$$;

revoke all on function public.reject_expense (uuid, uuid, text) from public;
grant execute on function public.reject_expense (uuid, uuid, text) to authenticated;

create or replace function public.mark_expense_paid (
  p_organisation_id uuid,
  p_expense_id uuid,
  p_payment_method public.expense_payment_method default 'bank'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense public.expenses%rowtype;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'expenses.approve') then
    raise exception 'Not authorised';
  end if;

  select * into v_expense
  from public.expenses
  where id = p_expense_id and organisation_id = p_organisation_id
  for update;

  if not found then
    raise exception 'Expense not found';
  end if;
  if v_expense.status <> 'approved' then
    raise exception 'Only approved expenses can be marked paid';
  end if;

  update public.expenses
  set
    status = 'paid',
    payment_method = p_payment_method,
    paid_at = now(),
    updated_at = now()
  where id = p_expense_id;
end;
$$;

revoke all on function public.mark_expense_paid (uuid, uuid, public.expense_payment_method) from public;
grant execute on function public.mark_expense_paid (uuid, uuid, public.expense_payment_method) to authenticated;

-- Optional fuel supplier on deliveries (Phase 6 extension).
drop function if exists public.record_fuel_delivery (uuid, uuid, uuid, numeric, text, text);

create or replace function public.record_fuel_delivery (
  p_organisation_id uuid,
  p_station_id uuid,
  p_tank_id uuid,
  p_litres numeric,
  p_reference text default null,
  p_note text default null,
  p_supplier_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tank public.tanks%rowtype;
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'inventory.receive_delivery') then
    raise exception 'Not authorised';
  end if;
  if p_litres is null or p_litres <= 0 then
    raise exception 'Litres must be positive';
  end if;

  select * into v_tank
  from public.tanks
  where id = p_tank_id
    and organisation_id = p_organisation_id
    and station_id = p_station_id;

  if not found then
    raise exception 'Tank not found';
  end if;

  if p_supplier_id is not null and not exists (
    select 1 from public.suppliers s
    where s.id = p_supplier_id
      and s.organisation_id = p_organisation_id
      and s.active
      and s.is_fuel_supplier
  ) then
    raise exception 'Fuel supplier not found';
  end if;

  perform private.apply_tank_litres_delta (p_tank_id, p_litres);

  insert into public.tank_movements (
    organisation_id, station_id, tank_id, kind, litres_delta,
    delivery_reference, note, supplier_id, recorded_by
  )
  values (
    p_organisation_id, p_station_id, p_tank_id, 'delivery', p_litres,
    nullif(trim(p_reference), ''), nullif(trim(p_note), ''), p_supplier_id, auth.uid ()
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_fuel_delivery (uuid, uuid, uuid, numeric, text, text, uuid) from public;
grant execute on function public.record_fuel_delivery (uuid, uuid, uuid, numeric, text, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.suppliers enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;

create policy suppliers_select on public.suppliers
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy expense_categories_select on public.expense_categories
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy expenses_select on public.expenses
for select to authenticated
using (private.is_active_org_member (organisation_id));