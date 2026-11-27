-- Customer vehicles (number plates), delete customer, credit sale plate validation.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.customer_vehicles (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  registration text not null,
  created_at timestamptz not null default now(),
  unique (customer_id, registration)
);

create index customer_vehicles_org_idx on public.customer_vehicles (organisation_id);
create index customer_vehicles_customer_idx on public.customer_vehicles (customer_id);

-- Migrate legacy single plate on customers.
insert into public.customer_vehicles (organisation_id, customer_id, registration)
select
  c.organisation_id,
  c.id,
  upper(regexp_replace(trim(c.vehicle_registration), '\s+', '', 'g'))
from public.customers c
where nullif(trim(c.vehicle_registration), '') is not null
on conflict (customer_id, registration) do nothing;

alter table public.customer_vehicles enable row level security;

create policy customer_vehicles_select on public.customer_vehicles
for select to authenticated
using (private.is_active_org_member (organisation_id));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.normalize_vehicle_registration (p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when nullif(trim(p_text), '') is null then null
    else upper(regexp_replace(trim(p_text), '\s+', '', 'g'))
  end;
$$;

revoke all on function private.normalize_vehicle_registration (text) from public;
grant execute on function private.normalize_vehicle_registration (text) to authenticated, service_role;

create or replace function private.assert_customer_vehicle (
  p_customer_id uuid,
  p_vehicle_registration text
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_reg text;
begin
  v_reg := private.normalize_vehicle_registration (p_vehicle_registration);
  select count(*)::integer into v_count
  from public.customer_vehicles cv
  where cv.customer_id = p_customer_id;

  if v_count = 0 then
    return v_reg;
  end if;

  if v_reg is null then
    raise exception 'Select a vehicle number plate';
  end if;

  if not exists (
    select 1 from public.customer_vehicles cv
    where cv.customer_id = p_customer_id and cv.registration = v_reg
  ) then
    raise exception 'Number plate is not registered for this customer';
  end if;

  return v_reg;
end;
$$;

revoke all on function private.assert_customer_vehicle (uuid, text) from public;
grant execute on function private.assert_customer_vehicle (uuid, text) to authenticated, service_role;

create or replace function private.insert_customer_vehicles (
  p_organisation_id uuid,
  p_customer_id uuid,
  p_vehicle_registrations text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw text;
  v_reg text;
begin
  if p_vehicle_registrations is null then
    return;
  end if;

  foreach v_raw in array p_vehicle_registrations loop
    v_reg := private.normalize_vehicle_registration (v_raw);
    if v_reg is null then
      continue;
    end if;
    insert into public.customer_vehicles (organisation_id, customer_id, registration)
    values (p_organisation_id, p_customer_id, v_reg)
    on conflict (customer_id, registration) do nothing;
  end loop;
end;
$$;

revoke all on function private.insert_customer_vehicles (uuid, uuid, text[]) from public;
grant execute on function private.insert_customer_vehicles (uuid, uuid, text[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- create_customer (vehicle list)
-- ---------------------------------------------------------------------------
drop function if exists public.create_customer (uuid, text, text, uuid, text, text, text, numeric, text);

create or replace function public.create_customer (
  p_organisation_id uuid,
  p_name text,
  p_customer_number text default null,
  p_station_id uuid default null,
  p_business_name text default null,
  p_phone text default null,
  p_vehicle_registration text default null,
  p_credit_limit numeric default 0,
  p_payment_terms text default null,
  p_vehicle_registrations text[] default null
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
  v_regs text[];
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
    private.normalize_vehicle_registration (p_vehicle_registration), p_credit_limit,
    nullif(trim(p_payment_terms), '')
  )
  returning id into v_id;

  v_regs := coalesce(p_vehicle_registrations, array[]::text[]);
  if p_vehicle_registration is not null and trim(p_vehicle_registration) <> '' then
    v_regs := v_regs || array[p_vehicle_registration];
  end if;

  perform private.insert_customer_vehicles (p_organisation_id, v_id, v_regs);

  return v_id;
end;
$$;

revoke all on function public.create_customer (uuid, text, text, uuid, text, text, text, numeric, text, text[]) from public;
grant execute on function public.create_customer (uuid, text, text, uuid, text, text, text, numeric, text, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Replace registered plates for a customer
-- ---------------------------------------------------------------------------
create or replace function public.set_customer_vehicles (
  p_organisation_id uuid,
  p_customer_id uuid,
  p_vehicle_registrations text[]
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
  if not private.has_org_permission (p_organisation_id, 'credit.create') then
    raise exception 'Not authorised';
  end if;

  if not exists (
    select 1 from public.customers c
    where c.id = p_customer_id and c.organisation_id = p_organisation_id
  ) then
    raise exception 'Customer not found';
  end if;

  delete from public.customer_vehicles
  where customer_id = p_customer_id and organisation_id = p_organisation_id;

  perform private.insert_customer_vehicles (p_organisation_id, p_customer_id, p_vehicle_registrations);

  update public.customers
  set vehicle_registration = (
    select cv.registration
    from public.customer_vehicles cv
    where cv.customer_id = p_customer_id
    order by cv.registration
    limit 1
  )
  where id = p_customer_id;
end;
$$;

revoke all on function public.set_customer_vehicles (uuid, uuid, text[]) from public;
grant execute on function public.set_customer_vehicles (uuid, uuid, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Delete customer (no ledger history)
-- ---------------------------------------------------------------------------
create or replace function public.delete_customer (
  p_organisation_id uuid,
  p_customer_id uuid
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
  if not private.has_org_permission (p_organisation_id, 'credit.create') then
    raise exception 'Not authorised';
  end if;

  if not exists (
    select 1 from public.customers c
    where c.id = p_customer_id and c.organisation_id = p_organisation_id
  ) then
    raise exception 'Customer not found';
  end if;

  if exists (
    select 1 from public.customer_ledger_entries e
    where e.customer_id = p_customer_id and e.organisation_id = p_organisation_id
  ) then
    raise exception 'Cannot delete a customer with credit history';
  end if;

  delete from public.customers
  where id = p_customer_id and organisation_id = p_organisation_id;
end;
$$;

revoke all on function public.delete_customer (uuid, uuid) from public;
grant execute on function public.delete_customer (uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Credit sales: require registered plate when customer has vehicles
-- ---------------------------------------------------------------------------
drop function if exists public.record_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, uuid, numeric);

create or replace function public.record_customer_credit_sale (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_customer_id uuid,
  p_fuel_product_id uuid,
  p_litres numeric default null,
  p_unit_price numeric default null,
  p_nozzle_id uuid default null,
  p_sale_amount numeric default null,
  p_vehicle_registration text default null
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
  v_litres numeric;
  v_amount numeric;
  v_outstanding numeric;
  v_credit_sale_id uuid;
  v_vehicle_reg text;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'credit.create') then
    raise exception 'Not authorised';
  end if;

  if (p_sale_amount is null or p_sale_amount <= 0) and (p_litres is null or p_litres <= 0) then
    raise exception 'Enter litres or a sale amount';
  end if;
  if p_sale_amount is not null and p_sale_amount > 0 and p_litres is not null and p_litres > 0 then
    raise exception 'Enter either litres or sale amount, not both';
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

  v_vehicle_reg := private.assert_customer_vehicle (p_customer_id, p_vehicle_registration);
  if v_vehicle_reg is null then
    v_vehicle_reg := private.normalize_vehicle_registration (v_customer.vehicle_registration);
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

  if p_sale_amount is not null and p_sale_amount > 0 then
    v_amount := round(p_sale_amount, 2);
    v_litres := round(v_amount / v_price, 3);
    if v_litres <= 0 then
      raise exception 'Sale amount is too low for the current fuel price';
    end if;
  else
    v_litres := p_litres;
    v_amount := round(v_litres * v_price, 2);
  end if;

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
    p_nozzle_id, p_fuel_product_id, v_litres, v_price, v_amount, v_vehicle_reg
  )
  returning id into v_credit_sale_id;

  insert into public.shift_credit_sales (
    organisation_id, station_id, shift_id, amount, litres,
    customer_id, credit_sale_id, employee_id, customer_label
  )
  values (
    v_shift.organisation_id, v_shift.station_id, v_shift.id, v_amount, v_litres,
    p_customer_id, v_credit_sale_id, v_shift.employee_id, v_customer.name
  );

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

revoke all on function public.record_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, uuid, numeric, text) from public;
grant execute on function public.record_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, uuid, numeric, text) to authenticated;

drop function if exists public.update_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, numeric);

create or replace function public.update_customer_credit_sale (
  p_organisation_id uuid,
  p_shift_credit_sale_id uuid,
  p_customer_id uuid,
  p_fuel_product_id uuid,
  p_litres numeric default null,
  p_unit_price numeric default null,
  p_sale_amount numeric default null,
  p_vehicle_registration text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scs public.shift_credit_sales;
  v_shift public.shifts;
  v_customer public.customers;
  v_credit_sale public.credit_sales;
  v_price numeric;
  v_litres numeric;
  v_amount numeric;
  v_outstanding numeric;
  v_old_customer_id uuid;
  v_old_amount numeric;
  v_vehicle_reg text;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'credit.create') then
    raise exception 'Not authorised';
  end if;

  if (p_sale_amount is null or p_sale_amount <= 0) and (p_litres is null or p_litres <= 0) then
    raise exception 'Enter litres or a sale amount';
  end if;
  if p_sale_amount is not null and p_sale_amount > 0 and p_litres is not null and p_litres > 0 then
    raise exception 'Enter either litres or sale amount, not both';
  end if;

  select * into v_scs
  from public.shift_credit_sales
  where id = p_shift_credit_sale_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Credit sale not found';
  end if;

  v_shift := private.assert_shift_open (v_scs.shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  if v_scs.credit_sale_id is null then
    raise exception 'This credit entry cannot be edited (missing sale link)';
  end if;

  select * into v_credit_sale
  from public.credit_sales
  where id = v_scs.credit_sale_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Credit sale record not found';
  end if;

  v_old_customer_id := v_scs.customer_id;
  v_old_amount := v_scs.amount;

  select * into v_customer
  from public.customers
  where id = p_customer_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Customer not found';
  end if;
  if v_customer.credit_status <> 'approved' then
    raise exception 'Customer is not approved for credit';
  end if;

  v_vehicle_reg := private.assert_customer_vehicle (p_customer_id, p_vehicle_registration);
  if v_vehicle_reg is null then
    v_vehicle_reg := coalesce(
      private.normalize_vehicle_registration (v_credit_sale.vehicle_registration),
      private.normalize_vehicle_registration (v_customer.vehicle_registration)
    );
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

  if p_sale_amount is not null and p_sale_amount > 0 then
    v_amount := round(p_sale_amount, 2);
    v_litres := round(v_amount / v_price, 3);
    if v_litres <= 0 then
      raise exception 'Sale amount is too low for the current fuel price';
    end if;
  else
    v_litres := p_litres;
    v_amount := round(v_litres * v_price, 2);
  end if;

  v_outstanding := private.customer_outstanding (p_customer_id);
  if p_customer_id = v_old_customer_id then
    if v_customer.credit_limit > 0 and v_outstanding - v_old_amount + v_amount > v_customer.credit_limit then
      raise exception 'Credit limit exceeded (balance %, limit %)', v_outstanding - v_old_amount + v_amount, v_customer.credit_limit;
    end if;
  else
    if v_customer.credit_limit > 0 and v_outstanding + v_amount > v_customer.credit_limit then
      raise exception 'Credit limit exceeded (balance %, limit %)', v_outstanding + v_amount, v_customer.credit_limit;
    end if;
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  update public.credit_sales
  set
    customer_id = p_customer_id,
    fuel_product_id = p_fuel_product_id,
    litres = v_litres,
    unit_price = v_price,
    amount = v_amount,
    vehicle_registration = v_vehicle_reg
  where id = v_credit_sale.id;

  update public.shift_credit_sales
  set
    amount = v_amount,
    litres = v_litres,
    customer_id = p_customer_id,
    customer_label = v_customer.name
  where id = v_scs.id;

  update public.customer_ledger_entries
  set
    customer_id = p_customer_id,
    amount = v_amount
  where credit_sale_id = v_credit_sale.id and entry_type = 'credit_sale';

  return v_credit_sale.id;
end;
$$;

revoke all on function public.update_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, numeric, text) from public;
grant execute on function public.update_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Attendant workspace: vehicles on credit customers
-- ---------------------------------------------------------------------------
create or replace function public.get_attendant_workspace (
  p_station_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_employee public.employees;
  v_station public.stations;
  v_shift public.shifts;
  v_result jsonb;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  select e.* into v_employee
  from public.employees e
  where e.user_id = auth.uid () and e.status = 'active'
  order by e.created_at
  limit 1;

  if not found then
    return jsonb_build_object(
      'linked', false,
      'message', 'No employee record linked to this login. Ask your manager to send a mobile invite.'
    );
  end if;

  if p_station_id is not null then
    select s.* into v_station
    from public.stations s
    join public.employee_station_assignments esa on esa.station_id = s.id
    where s.id = p_station_id
      and esa.employee_id = v_employee.id
      and s.organisation_id = v_employee.organisation_id;

    if not found then
      raise exception 'You are not assigned to this station';
    end if;
  else
    select s.* into v_station
    from public.stations s
    join public.employee_station_assignments esa on esa.station_id = s.id
    where esa.employee_id = v_employee.id
      and s.organisation_id = v_employee.organisation_id
    order by esa.is_primary desc, s.name
    limit 1;
  end if;

  if v_station.id is not null then
    select * into v_shift
    from public.shifts sh
    where sh.station_id = v_station.id
      and sh.employee_id = v_employee.id
      and sh.status in ('open', 'reopened')
    order by sh.start_time desc
    limit 1;
  end if;

  v_result := jsonb_build_object(
    'linked', true,
    'employee', jsonb_build_object(
      'id', v_employee.id,
      'full_name', v_employee.full_name,
      'employee_number', v_employee.employee_number,
      'organisation_id', v_employee.organisation_id
    ),
    'permissions', public.get_my_org_permissions (v_employee.organisation_id),
    'stations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'station_code', s.station_code,
        'is_primary', esa.is_primary
      ) order by esa.is_primary desc, s.name), '[]'::jsonb)
      from public.employee_station_assignments esa
      join public.stations s on s.id = esa.station_id
      where esa.employee_id = v_employee.id
    ),
    'station', case when v_station.id is null then null else jsonb_build_object(
      'id', v_station.id,
      'name', v_station.name,
      'station_code', v_station.station_code,
      'organisation_id', v_station.organisation_id
    ) end,
    'open_shift', case when v_shift.id is null then null else jsonb_build_object(
      'id', v_shift.id,
      'shift_number', v_shift.shift_number,
      'status', v_shift.status,
      'opening_m_pesa_balance', v_shift.opening_m_pesa_balance,
      'opening_cash_balance', v_shift.opening_cash_balance,
      'closing_m_pesa_balance', v_shift.closing_m_pesa_balance,
      'closing_cash_count', v_shift.closing_cash_count,
      'start_time', v_shift.start_time
    ) end,
    'machines', case when v_station.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'name', m.name,
        'machine_number', m.machine_number
      ) order by m.machine_number), '[]'::jsonb)
      from public.machines m
      where m.station_id = v_station.id
    ) end,
    'nozzles', case when v_station.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', n.id,
        'machine_id', n.machine_id,
        'nozzle_number', n.nozzle_number,
        'fuel_product_id', n.fuel_product_id
      ) order by n.machine_id, n.nozzle_number), '[]'::jsonb)
      from public.nozzles n
      where n.station_id = v_station.id
    ) end,
    'machine_assignments', case when v_shift.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', sma.id,
        'machine_id', sma.machine_id
      )), '[]'::jsonb)
      from public.shift_machine_assignments sma
      where sma.shift_id = v_shift.id
    ) end,
    'nozzle_assignments', case when v_shift.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', sna.id,
        'nozzle_id', sna.nozzle_id,
        'opening_reading', sna.opening_reading,
        'closing_reading', sna.closing_reading,
        'status', sna.status
      )), '[]'::jsonb)
      from public.shift_nozzle_assignments sna
      where sna.shift_id = v_shift.id
    ) end,
    'credit_customers', case when v_station.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'customer_number', c.customer_number,
        'vehicles', coalesce((
          select jsonb_agg(cv.registration order by cv.registration)
          from public.customer_vehicles cv
          where cv.customer_id = c.id
        ), '[]'::jsonb)
      ) order by c.name), '[]'::jsonb)
      from public.customers c
      where c.organisation_id = v_employee.organisation_id
        and c.credit_status = 'approved'
        and (c.station_id is null or c.station_id = v_station.id)
    ) end,
    'fuel_products', case when v_station.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', fp.id,
        'label', fp.name,
        'selling_price', sfp.current_selling_price
      ) order by fp.name), '[]'::jsonb)
      from public.station_fuel_products sfp
      join public.fuel_products fp on fp.id = sfp.fuel_product_id
      where sfp.station_id = v_station.id and sfp.active
    ) end,
    'till_movements', case when v_shift.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', tm.id,
        'kind', tm.kind,
        'amount', tm.amount,
        'note', tm.note
      ) order by tm.created_at), '[]'::jsonb)
      from public.shift_till_movements tm
      where tm.shift_id = v_shift.id
    ) end,
    'credit_sales', case when v_shift.id is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', scs.id,
        'amount', scs.amount,
        'litres', scs.litres,
        'customer_label', scs.customer_label,
        'customer_id', scs.customer_id,
        'fuel_product_id', cs.fuel_product_id,
        'vehicle_registration', cs.vehicle_registration
      ) order by scs.created_at), '[]'::jsonb)
      from public.shift_credit_sales scs
      left join public.credit_sales cs on cs.id = scs.credit_sale_id
      where scs.shift_id = v_shift.id
    ) end
  );

  return v_result;
end;
$$;