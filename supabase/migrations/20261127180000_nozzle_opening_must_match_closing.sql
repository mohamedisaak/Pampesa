-- Opening meter reading on a new shift must continue from the last closing reading.

create or replace function private.last_nozzle_closing_reading (p_nozzle_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select sna.closing_reading
  from public.shift_nozzle_assignments sna
  where sna.nozzle_id = p_nozzle_id
    and sna.closing_reading is not null
  order by coalesce(sna.assignment_end, sna.updated_at, sna.created_at) desc
  limit 1;
$$;

revoke all on function private.last_nozzle_closing_reading (uuid) from public;
grant execute on function private.last_nozzle_closing_reading (uuid) to authenticated, service_role;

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
  v_blocker record;
  v_expected numeric;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.start') then
    raise exception 'Not authorised';
  end if;
  v_shift := private.assert_shift_operator (p_organisation_id, p_shift_id);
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
    raise exception 'Take the pump machine on this shift before recording nozzle readings';
  end if;
  if exists (
    select 1
    from public.shift_nozzle_assignments sna
    where sna.shift_id = v_shift.id
      and sna.nozzle_id = p_nozzle_id
      and sna.status = 'active'
      and sna.assignment_end is null
  ) then
    raise exception 'This nozzle already has an opening reading on your shift';
  end if;

  select sna.id, sh.shift_number, e.full_name
  into v_blocker
  from public.shift_nozzle_assignments sna
  join public.shifts sh on sh.id = sna.shift_id
  join public.employees e on e.id = sna.employee_id
  where sna.nozzle_id = p_nozzle_id
    and sna.status = 'active'
    and sna.assignment_end is null
    and sh.status in ('open', 'reopened')
    and sna.shift_id <> v_shift.id
  limit 1;

  if found then
    raise exception 'Nozzle is still active on shift % (%). Close or hand over that shift first',
      v_blocker.shift_number, v_blocker.full_name;
  end if;

  v_expected := private.last_nozzle_closing_reading (p_nozzle_id);
  if v_expected is not null then
    if round(p_opening_reading::numeric, 3) is distinct from round(v_expected::numeric, 3) then
      raise exception
        'Opening reading must match the last closing reading for this nozzle (% L). You entered % L.',
        to_char(v_expected, 'FM999999990.000'),
        to_char(p_opening_reading, 'FM999999990.000');
    end if;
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

-- Surface last closing on each nozzle for attendant UI hints.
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
        'fuel_product_id', n.fuel_product_id,
        'last_closing_reading', private.last_nozzle_closing_reading (n.id)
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