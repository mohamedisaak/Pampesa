-- Only one active shift_nozzle_assignment per nozzle (exclusion constraint).
-- End assignments that were left active when their shift was already submitted/closed.

update public.shift_nozzle_assignments sna
set
  status = 'ended',
  assignment_end = coalesce(sna.assignment_end, now()),
  updated_at = now()
from public.shifts sh
where sh.id = sna.shift_id
  and sna.status = 'active'
  and sna.assignment_end is null
  and sh.status not in ('open', 'reopened');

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

  update public.shift_nozzle_assignments
  set
    status = 'ended',
    assignment_end = now(),
    updated_at = now()
  where shift_id = v_shift.id
    and status = 'active'
    and assignment_end is null;

  update public.shift_machine_assignments
  set
    status = 'ended',
    assignment_end = now(),
    updated_at = now()
  where shift_id = v_shift.id
    and status = 'active'
    and assignment_end is null;

  update public.shifts
  set status = 'submitted', submitted_at = now(), end_time = coalesce(end_time, now()), updated_at = now()
  where id = v_shift.id;
end;
$$;