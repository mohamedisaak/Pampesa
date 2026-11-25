-- Attendant / supervisor roles, employee login linking, mobile workspace RPCs, shift self-service guards.

-- ---------------------------------------------------------------------------
-- Link invitations to employee records
-- ---------------------------------------------------------------------------
alter table public.organisation_invitations
add column if not exists employee_id uuid references public.employees (id) on delete set null;

create index if not exists organisation_invitations_employee_idx
on public.organisation_invitations (employee_id);

-- ---------------------------------------------------------------------------
-- Bootstrap roles: attendant + supervisor (new organisations)
-- ---------------------------------------------------------------------------
create or replace function private.bootstrap_organisation_roles (p_organisation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_role_id uuid;
  v_member_role_id uuid;
  v_attendant_role_id uuid;
  v_supervisor_role_id uuid;
begin
  insert into public.organisation_roles (organisation_id, code, name, is_system)
  values (p_organisation_id, 'owner', 'Owner', true)
  returning id into v_owner_role_id;

  insert into public.organisation_roles (organisation_id, code, name, is_system)
  values (p_organisation_id, 'member', 'Member', true)
  returning id into v_member_role_id;

  insert into public.organisation_roles (organisation_id, code, name, is_system)
  values (p_organisation_id, 'attendant', 'Pump attendant', true)
  returning id into v_attendant_role_id;

  insert into public.organisation_roles (organisation_id, code, name, is_system)
  values (p_organisation_id, 'supervisor', 'Supervisor', true)
  returning id into v_supervisor_role_id;

  insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
  select v_owner_role_id, p.id from public.organisation_permissions p;

  insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
  select v_member_role_id, p.id
  from public.organisation_permissions p
  where p.code in ('stations.view', 'shifts.view', 'reports.view');

  insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
  select v_attendant_role_id, p.id
  from public.organisation_permissions p
  where p.code in (
    'stations.view',
    'shifts.view',
    'shifts.start',
    'shifts.close',
    'shifts.submit',
    'credit.create',
    'credit.record_payment',
    'tills.record_movement'
  );

  insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
  select v_supervisor_role_id, p.id
  from public.organisation_permissions p
  where p.code in (
    'stations.view',
    'shifts.view',
    'shifts.approve',
    'shifts.reopen',
    'credit.view',
    'reports.view'
  );
end;
$$;

-- Backfill attendant + supervisor roles on existing organisations
do $$
declare
  v_org record;
  v_attendant_id uuid;
  v_supervisor_id uuid;
begin
  for v_org in select id from public.organisations loop
    if not exists (
      select 1 from public.organisation_roles
      where organisation_id = v_org.id and code = 'attendant'
    ) then
      insert into public.organisation_roles (organisation_id, code, name, is_system)
      values (v_org.id, 'attendant', 'Pump attendant', true)
      returning id into v_attendant_id;

      insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
      select v_attendant_id, p.id
      from public.organisation_permissions p
      where p.code in (
        'stations.view',
        'shifts.view',
        'shifts.start',
        'shifts.close',
        'shifts.submit',
        'credit.create',
        'credit.record_payment',
        'tills.record_movement'
      );
    end if;

    if not exists (
      select 1 from public.organisation_roles
      where organisation_id = v_org.id and code = 'supervisor'
    ) then
      insert into public.organisation_roles (organisation_id, code, name, is_system)
      values (v_org.id, 'supervisor', 'Supervisor', true)
      returning id into v_supervisor_id;

      insert into public.organisation_role_permissions (organisation_role_id, organisation_permission_id)
      select v_supervisor_id, p.id
      from public.organisation_permissions p
      where p.code in (
        'stations.view',
        'shifts.view',
        'shifts.approve',
        'shifts.reopen',
        'credit.view',
        'reports.view'
      );
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.linked_employee_id (p_organisation_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id
  from public.employees e
  where e.organisation_id = p_organisation_id
    and e.user_id = auth.uid ()
    and e.status = 'active'
  limit 1;
$$;

revoke all on function private.linked_employee_id (uuid) from public;
grant execute on function private.linked_employee_id (uuid) to authenticated, service_role;

create or replace function private.assert_shift_operator (
  p_organisation_id uuid,
  p_shift_id uuid
)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_employee_id uuid;
begin
  v_shift := private.assert_shift_open (p_shift_id);

  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  v_employee_id := private.linked_employee_id (p_organisation_id);
  if v_employee_id is not null and v_shift.employee_id is distinct from v_employee_id then
    raise exception 'You can only work on your own shift';
  end if;

  return v_shift;
end;
$$;

revoke all on function private.assert_shift_operator (uuid, uuid) from public;
grant execute on function private.assert_shift_operator (uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Permissions for UI
-- ---------------------------------------------------------------------------
create or replace function public.get_my_org_permissions (p_organisation_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    array_agg(distinct op.code order by op.code),
    '{}'::text[]
  )
  from public.organisation_members m
  join public.organisation_member_roles mr on mr.organisation_member_id = m.id
  join public.organisation_role_permissions rp on rp.organisation_role_id = mr.organisation_role_id
  join public.organisation_permissions op on op.id = rp.organisation_permission_id
  where m.organisation_id = p_organisation_id
    and m.user_id = auth.uid ()
    and m.status = 'active';
$$;

revoke all on function public.get_my_org_permissions (uuid) from public;
grant execute on function public.get_my_org_permissions (uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Invite employee → attendant app login
-- ---------------------------------------------------------------------------
create or replace function public.invite_employee_as_attendant (
  p_organisation_id uuid,
  p_employee_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee public.employees;
  v_role_id uuid;
  v_token uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'employees.update') then
    raise exception 'Not authorised';
  end if;

  select * into v_employee
  from public.employees
  where id = p_employee_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Employee not found';
  end if;

  if v_employee.email is null or trim(v_employee.email) = '' then
    raise exception 'Add an email on the employee record before inviting them';
  end if;

  if v_employee.user_id is not null then
    raise exception 'Employee already has a login linked';
  end if;

  select id into v_role_id
  from public.organisation_roles
  where organisation_id = p_organisation_id and code = 'attendant';

  if v_role_id is null then
    raise exception 'Attendant role missing — apply latest migration';
  end if;

  update public.organisation_invitations
  set status = 'revoked', updated_at = now()
  where organisation_id = p_organisation_id
    and employee_id = p_employee_id
    and status = 'pending';

  insert into public.organisation_invitations (
    organisation_id, email, organisation_role_id, invited_by, status, employee_id
  )
  values (
    p_organisation_id,
    lower(trim(v_employee.email)),
    v_role_id,
    auth.uid (),
    'pending',
    p_employee_id
  )
  returning token into v_token;

  return v_token;
end;
$$;

revoke all on function public.invite_employee_as_attendant (uuid, uuid) from public;
grant execute on function public.invite_employee_as_attendant (uuid, uuid) to authenticated;

create or replace function public.link_employee_to_signed_in_user (
  p_organisation_id uuid,
  p_employee_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee public.employees;
  v_email text;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'employees.update') then
    raise exception 'Not authorised';
  end if;

  select * into v_employee
  from public.employees
  where id = p_employee_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Employee not found';
  end if;

  v_email := lower(trim(coalesce(v_employee.email, '')));
  if v_email = '' then
    raise exception 'Employee has no email on file';
  end if;

  if lower(trim(coalesce(auth.jwt () ->> 'email', ''))) <> v_email then
    raise exception 'Signed-in user email must match the employee email';
  end if;

  if exists (
    select 1 from public.employees
    where organisation_id = p_organisation_id
      and user_id = auth.uid ()
      and id <> p_employee_id
  ) then
    raise exception 'This login is already linked to another employee';
  end if;

  update public.employees
  set user_id = auth.uid (), updated_at = now()
  where id = p_employee_id;
end;
$$;

revoke all on function public.link_employee_to_signed_in_user (uuid, uuid) from public;
grant execute on function public.link_employee_to_signed_in_user (uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Accept invitation: attach employee.user_id
-- ---------------------------------------------------------------------------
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

  if v_inv.employee_id is not null then
    update public.employees
    set user_id = auth.uid (), updated_at = now()
    where id = v_inv.employee_id
      and organisation_id = v_inv.organisation_id
      and user_id is null;
  end if;

  update public.organisation_invitations
  set status = 'accepted', updated_at = now()
  where id = v_inv.id;

  return v_inv.organisation_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mobile workspace payload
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

revoke all on function public.get_attendant_workspace (uuid) from public;
grant execute on function public.get_attendant_workspace (uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- open_attendant_shift: attendants may only open for themselves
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
  v_linked uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'shifts.start') then
    raise exception 'Not authorised to start shifts';
  end if;

  v_linked := private.linked_employee_id (p_organisation_id);
  if v_linked is not null and v_linked <> p_employee_id then
    raise exception 'Attendants can only open their own shift';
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

  if exists (
    select 1 from public.shifts sh
    where sh.station_id = p_station_id
      and sh.employee_id = p_employee_id
      and sh.status in ('open', 'reopened')
  ) then
    raise exception 'You already have an open shift at this station';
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

-- Enforce attendant self-service on core shift mutations (owners without employee link are unrestricted).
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
  v_shift := private.assert_shift_operator (p_organisation_id, p_shift_id);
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

create or replace function public.set_shift_closing_balances (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_closing_m_pesa_balance numeric,
  p_actual_cash_count numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised';
  end if;
  if p_closing_m_pesa_balance is null or p_closing_m_pesa_balance < 0 then
    raise exception 'Closing M-Pesa balance must be zero or more';
  end if;
  if p_actual_cash_count is null or p_actual_cash_count < 0 then
    raise exception 'Cash counted must be zero or more';
  end if;
  v_shift := private.assert_shift_operator (p_organisation_id, p_shift_id);
  perform private.clear_shift_reconciliation (v_shift.id);
  update public.shifts
  set
    closing_m_pesa_balance = p_closing_m_pesa_balance,
    closing_cash_count = p_actual_cash_count,
    updated_at = now()
  where id = v_shift.id;
end;
$$;

create or replace function public.record_till_movement (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_kind public.till_movement_kind,
  p_amount numeric,
  p_direction text default null,
  p_note text default null,
  p_client_mutation_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_direction text;
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised to close a shift';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  v_shift := private.assert_shift_operator (p_organisation_id, p_shift_id);
  v_direction := case p_kind
    when 'withdrawal' then 'out'
    when 'fee' then 'out'
    when 'non_sales_receipt' then 'in'
    when 'debt_payment' then 'in'
    when 'other_incoming' then 'in'
    when 'reversal' then p_direction
  end;
  if v_direction not in ('in', 'out') then
    raise exception 'Reversal requires a direction';
  end if;
  perform private.clear_shift_reconciliation (v_shift.id);
  begin
    insert into public.shift_till_movements (
      organisation_id, station_id, shift_id, kind, direction, amount, note, client_mutation_id
    )
    values (
      v_shift.organisation_id, v_shift.station_id, v_shift.id,
      p_kind, v_direction, p_amount, nullif(trim(p_note), ''), nullif(trim(p_client_mutation_id), '')
    )
    returning id into v_id;
  exception
    when unique_violation then
      raise exception 'Duplicate offline transaction';
  end;
  return v_id;
end;
$$;

create or replace function public.submit_shift (
  p_organisation_id uuid,
  p_shift_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_linked uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.submit') then
    raise exception 'Not authorised';
  end if;
  select * into v_shift from public.shifts where id = p_shift_id and organisation_id = p_organisation_id;
  if not found then
    raise exception 'Shift not found';
  end if;
  v_linked := private.linked_employee_id (p_organisation_id);
  if v_linked is not null and v_linked <> v_shift.employee_id then
    raise exception 'You can only submit your own shift';
  end if;
  if v_shift.status not in ('open', 'reopened') then
    raise exception 'Cannot move a shift from % to submitted', v_shift.status;
  end if;
  if not exists (select 1 from public.shift_reconciliations where shift_id = v_shift.id) then
    raise exception 'Calculate the shift before submitting it';
  end if;
  update public.shifts
  set status = 'submitted', submitted_at = now(), end_time = coalesce(end_time, now()), updated_at = now()
  where id = v_shift.id;
end;
$$;

-- reconcile_shift (phase 6 body): attendant self-check before calculation
create or replace function public.reconcile_shift (
  p_organisation_id uuid,
  p_shift_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_rec_id uuid;
  v_assignment record;
  v_segment record;
  v_seg_count integer;
  v_price numeric;
  v_litres numeric;
  v_sales numeric;
  v_total_litres numeric := 0;
  v_total_sales numeric := 0;
  v_sales_complete boolean := true;
  v_flags text[] := '{}';
  v_w numeric := 0;
  v_f numeric := 0;
  v_i numeric := 0;
  v_d numeric := 0;
  v_a numeric := 0;
  v_rev_out numeric := 0;
  v_rev_in numeric := 0;
  v_cash_debt numeric := 0;
  v_credit numeric := 0;
  v_other numeric := 0;
  v_mpesa numeric;
  v_expected numeric;
  v_variance numeric;
  v_outcome public.reconciliation_outcome := 'incomplete';
  v_price_changed boolean;
  v_dip record;
  v_nozzle_litres numeric;
  v_mov_delta numeric;
  v_expected_closing numeric;
  v_tank_variance numeric;
  v_tank_checks jsonb := '[]'::jsonb;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised';
  end if;

  v_shift := private.assert_shift_operator (p_organisation_id, p_shift_id);

  if exists (
    select 1 from public.shift_reconciliations
    where shift_id = v_shift.id and inventory_applied
  ) then
    raise exception 'Shift stock has been posted. Reopen the shift before calculating again';
  end if;

  insert into public.shift_reconciliations (
    organisation_id, station_id, shift_id, outcome, calculated_by
  )
  values (v_shift.organisation_id, v_shift.station_id, v_shift.id, 'incomplete', auth.uid ())
  on conflict (shift_id) do update
    set calculated_at = now(), calculated_by = auth.uid (), inventory_applied = false
  returning id into v_rec_id;

  delete from public.shift_reconciliation_lines where reconciliation_id = v_rec_id;

  for v_assignment in
    select sna.*, n.fuel_product_id, n.current_tank_id
    from public.shift_nozzle_assignments sna
    join public.nozzles n on n.id = sna.nozzle_id
    where sna.shift_id = v_shift.id
      and sna.status <> 'cancelled'
  loop
    select count(*) into v_seg_count
    from public.shift_meter_segments s
    where s.shift_nozzle_assignment_id = v_assignment.id;

    if v_seg_count = 0 then
      if v_assignment.closing_reading is null then
        v_flags := array_append(v_flags, 'missing_closing_reading');
        v_sales_complete := false;
        continue;
      end if;
      if v_assignment.closing_reading < v_assignment.opening_reading then
        raise exception 'Closing reading cannot be less than opening reading';
      end if;

      select sfp.current_selling_price into v_price
      from public.station_fuel_products sfp
      where sfp.station_id = v_shift.station_id
        and sfp.fuel_product_id = v_assignment.fuel_product_id
        and sfp.active;

      if v_price is null then
        v_flags := array_append(v_flags, 'missing_selling_price');
        v_sales_complete := false;
        continue;
      end if;

      select exists (
        select 1
        from public.fuel_price_history h
        join public.station_fuel_products sfp on sfp.id = h.station_fuel_product_id
        where sfp.station_id = v_shift.station_id
          and sfp.fuel_product_id = v_assignment.fuel_product_id
          and h.effective_at > v_shift.start_time
      ) into v_price_changed;

      v_litres := v_assignment.closing_reading - v_assignment.opening_reading;

      if v_price_changed then
        v_flags := array_append(v_flags, 'missing_price_boundary');
        v_sales_complete := false;
        continue;
      end if;

      v_sales := round(v_litres * v_price, 2);
      v_total_litres := v_total_litres + v_litres;
      v_total_sales := v_total_sales + v_sales;

      insert into public.shift_reconciliation_lines (
        reconciliation_id, shift_nozzle_assignment_id, fuel_product_id, tank_id,
        litres, selling_price, sales_value, included
      )
      values (
        v_rec_id, v_assignment.id, v_assignment.fuel_product_id, v_assignment.current_tank_id,
        v_litres, v_price, v_sales, true
      );
    else
      for v_segment in
        select * from public.shift_meter_segments
        where shift_nozzle_assignment_id = v_assignment.id
        order by segment_index
      loop
        if v_segment.closing_reading < v_segment.opening_reading then
          raise exception 'Segment closing reading cannot be less than opening';
        end if;
        v_litres := v_segment.closing_reading - v_segment.opening_reading;
        v_sales := round(v_litres * v_segment.selling_price, 2);
        v_total_litres := v_total_litres + v_litres;
        v_total_sales := v_total_sales + v_sales;

        insert into public.shift_reconciliation_lines (
          reconciliation_id, shift_nozzle_assignment_id, fuel_product_id, tank_id,
          litres, selling_price, sales_value, included
        )
        values (
          v_rec_id, v_assignment.id, v_assignment.fuel_product_id, v_assignment.current_tank_id,
          v_litres, v_segment.selling_price, v_sales, true
        );
      end loop;
    end if;
  end loop;

  select coalesce(sum(amount), 0) into v_credit
  from public.shift_credit_sales
  where shift_id = v_shift.id;

  select coalesce(sum(amount), 0) into v_other
  from public.shift_other_non_cash_sales
  where shift_id = v_shift.id;

  select
    coalesce(sum(case when kind = 'withdrawal' then amount else 0 end), 0),
    coalesce(sum(case when kind = 'fee' then amount else 0 end), 0),
    coalesce(sum(case when kind = 'other_incoming' then amount else 0 end), 0),
    coalesce(sum(case when kind = 'debt_payment' then amount else 0 end), 0),
    coalesce(sum(case when kind = 'non_sales_receipt' then amount else 0 end), 0),
    coalesce(sum(case when kind = 'reversal' and direction = 'out' then amount else 0 end), 0),
    coalesce(sum(case when kind = 'reversal' and direction = 'in' then amount else 0 end), 0),
    coalesce(sum(case when kind = 'cash_debt_payment' then amount else 0 end), 0)
  into v_w, v_f, v_i, v_d, v_a, v_rev_out, v_rev_in, v_cash_debt
  from public.shift_till_movements
  where shift_id = v_shift.id;

  if v_shift.closing_m_pesa_balance is null then
    v_flags := array_append(v_flags, 'missing_mpesa_closing');
    v_mpesa := null;
  else
    v_mpesa := round(
      v_shift.closing_m_pesa_balance
      - v_shift.opening_m_pesa_balance
      + v_w + v_f + v_rev_out
      - v_i - v_d - v_a - v_rev_in,
      2
    );
  end if;

  if v_sales_complete and v_mpesa is not null then
    v_expected := round(v_total_sales - v_mpesa - v_credit - v_other + v_cash_debt, 2);
    if v_shift.closing_cash_count is null then
      v_flags := array_append(v_flags, 'missing_cash_count');
      v_variance := null;
    else
      v_variance := round(v_shift.closing_cash_count - v_expected, 2);
    end if;
  else
    v_expected := null;
    v_variance := null;
  end if;

  if v_variance is null or not v_sales_complete or v_mpesa is null then
    v_outcome := 'incomplete';
  elsif v_variance = 0 then
    v_outcome := 'balanced';
  elsif v_variance < 0 then
    v_outcome := 'shortage';
  else
    v_outcome := 'surplus';
  end if;

  for v_dip in
    select d.*, t.tank_number, t.fuel_product_id
    from public.shift_tank_dips d
    join public.tanks t on t.id = d.tank_id
    where d.shift_id = v_shift.id
  loop
    select coalesce(sum(litres), 0) into v_nozzle_litres
    from public.shift_reconciliation_lines
    where reconciliation_id = v_rec_id
      and tank_id = v_dip.tank_id
      and included;

    v_mov_delta := private.tank_movements_delta_since (v_dip.tank_id, v_shift.start_time);
    v_expected_closing := v_dip.opening_dip + v_mov_delta - v_nozzle_litres;

    if v_dip.closing_dip is null then
      v_flags := array_append(v_flags, 'missing_tank_closing_dip');
      v_tank_variance := null;
    else
      v_tank_variance := round(v_dip.closing_dip - v_expected_closing, 3);
      if v_tank_variance <> 0 then
        v_flags := array_append(v_flags, 'tank_variance');
      end if;
    end if;

    v_tank_checks := v_tank_checks || jsonb_build_object(
      'tank_id', v_dip.tank_id,
      'tank_number', v_dip.tank_number,
      'fuel_product_id', v_dip.fuel_product_id,
      'opening_dip', to_char(v_dip.opening_dip, 'FM999999999990.000'),
      'closing_dip', case when v_dip.closing_dip is null then null else to_char(v_dip.closing_dip, 'FM999999999990.000') end,
      'movements_delta', to_char(v_mov_delta, 'FM999999999990.000'),
      'nozzle_litres', to_char(v_nozzle_litres, 'FM999999999990.000'),
      'expected_closing', to_char(v_expected_closing, 'FM999999999990.000'),
      'variance_litres', case when v_tank_variance is null then null else to_char(v_tank_variance, 'FM999999999990.000') end
    );
  end loop;

  if cardinality(v_flags) > 0 then
    select coalesce(array_agg(distinct flag), '{}'::text[])
    into v_flags
    from unnest(v_flags) as flag;
  end if;

  update public.shift_reconciliations
  set
    total_litres = v_total_litres,
    total_fuel_sales = case when v_sales_complete then v_total_sales else null end,
    mpesa_fuel_collections = v_mpesa,
    withdrawals_total = v_w,
    fees_total = v_f,
    debt_payments_total = v_d,
    non_sales_receipts_total = v_i + v_a,
    credit_sales = v_credit,
    other_non_cash = v_other,
    expected_cash = v_expected,
    actual_cash_count = v_shift.closing_cash_count,
    cash_variance = v_variance,
    outcome = v_outcome,
    flags = v_flags,
    calculated_at = now()
  where id = v_rec_id;

  return jsonb_build_object(
    'id', v_rec_id,
    'outcome', v_outcome,
    'total_litres', to_char(v_total_litres, 'FM999999999990.000'),
    'total_fuel_sales', case when v_sales_complete then to_char(v_total_sales, 'FM999999999990.00') else null end,
    'mpesa_fuel_collections', case when v_mpesa is null then null else to_char(v_mpesa, 'FM999999999990.00') end,
    'withdrawals_total', to_char(v_w, 'FM999999999990.00'),
    'fees_total', to_char(v_f, 'FM999999999990.00'),
    'debt_payments_total', to_char(v_d, 'FM999999999990.00'),
    'credit_sales', to_char(v_credit, 'FM999999999990.00'),
    'other_non_cash', to_char(v_other, 'FM999999999990.00'),
    'expected_cash', case when v_expected is null then null else to_char(v_expected, 'FM999999999990.00') end,
    'actual_cash_count', case when v_shift.closing_cash_count is null then null else to_char(v_shift.closing_cash_count, 'FM999999999990.00') end,
    'cash_variance', case when v_variance is null then null else to_char(v_variance, 'FM999999999990.00') end,
    'flags', to_jsonb(v_flags),
    'tank_checks', v_tank_checks
  );
end;
$$;