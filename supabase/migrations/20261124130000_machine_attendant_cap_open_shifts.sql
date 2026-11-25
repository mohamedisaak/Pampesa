-- Machine attendant cap must reflect who is on the pump *now*, not stale rows from ended shifts.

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
  join public.shifts sh on sh.id = sma.shift_id
  where sma.machine_id = new.machine_id
    and sma.status = 'active'
    and sma.assignment_end is null
    and sh.status in ('open', 'reopened')
    and sma.id is distinct from new.id;

  if v_count >= 2 then
    raise exception 'A machine cannot have more than two attendants at the same time';
  end if;

  return new;
end;
$$;

-- Close out assignments left active when shifts were already submitted/closed.
update public.shift_machine_assignments sma
set
  status = 'ended',
  assignment_end = coalesce(sma.assignment_end, now()),
  updated_at = now()
from public.shifts sh
where sh.id = sma.shift_id
  and sma.status = 'active'
  and sma.assignment_end is null
  and sh.status not in ('open', 'reopened');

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