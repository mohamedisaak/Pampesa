-- Include saved closing balances in mobile workspace payload.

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
        'label', fp.name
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
        'customer_label', scs.customer_label
      ) order by scs.created_at), '[]'::jsonb)
      from public.shift_credit_sales scs
      where scs.shift_id = v_shift.id
    ) end
  );

  return v_result;
end;
$$;