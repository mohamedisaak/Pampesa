-- Edit a credit sale on an open shift (fix attendant mistakes).

create or replace function public.update_customer_credit_sale (
  p_organisation_id uuid,
  p_shift_credit_sale_id uuid,
  p_customer_id uuid,
  p_fuel_product_id uuid,
  p_litres numeric default null,
  p_unit_price numeric default null,
  p_sale_amount numeric default null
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
    vehicle_registration = v_customer.vehicle_registration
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

revoke all on function public.update_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, numeric) from public;
grant execute on function public.update_customer_credit_sale (uuid, uuid, uuid, uuid, numeric, numeric, numeric) to authenticated;

-- Expose customer & fuel on workspace credit_sales for edit form.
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
        'customer_number', c.customer_number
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
        'fuel_product_id', cs.fuel_product_id
      ) order by scs.created_at), '[]'::jsonb)
      from public.shift_credit_sales scs
      left join public.credit_sales cs on cs.id = scs.credit_sale_id
      where scs.shift_id = v_shift.id
    ) end
  );

  return v_result;
end;
$$;