-- Managers may void mistaken shifts (open, reopened, or incomplete submitted) without approval.

create or replace function public.cancel_shift (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_rec public.shift_reconciliations;
  v_line record;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not (
    private.has_org_permission (p_organisation_id, 'shifts.approve')
    or private.has_org_permission (p_organisation_id, 'shifts.reopen')
  ) then
    raise exception 'Not authorised';
  end if;

  select * into v_shift
  from public.shifts
  where id = p_shift_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Shift not found';
  end if;

  if v_shift.status not in ('open', 'reopened', 'submitted') then
    raise exception 'Only open, reopened, or submitted shifts can be cancelled (current status: %)', v_shift.status;
  end if;

  select * into v_rec
  from public.shift_reconciliations
  where shift_id = v_shift.id;

  if found and v_rec.inventory_applied then
    for v_line in
      select tank_id, sum(litres) as litres
      from public.shift_reconciliation_lines
      where reconciliation_id = v_rec.id and included and tank_id is not null
      group by tank_id
    loop
      update public.tanks
      set current_stock_litres = current_stock_litres + v_line.litres, updated_at = now()
      where id = v_line.tank_id;
    end loop;

    update public.shift_reconciliations
    set inventory_applied = false
    where id = v_rec.id;
  end if;

  update public.shift_machine_assignments
  set
    status = 'ended',
    assignment_end = now(),
    updated_at = now()
  where shift_id = v_shift.id
    and status = 'active'
    and assignment_end is null;

  update public.shift_nozzle_assignments
  set
    status = 'ended',
    assignment_end = now(),
    updated_at = now()
  where shift_id = v_shift.id
    and status = 'active'
    and assignment_end is null;

  update public.shifts
  set
    status = 'cancelled',
    end_time = coalesce(end_time, now()),
    updated_at = now()
  where id = v_shift.id;

  insert into public.audit_logs (
    organisation_id, station_id, actor_user_id, action, target_type, target_id, metadata
  )
  values (
    v_shift.organisation_id,
    v_shift.station_id,
    auth.uid (),
    'shift.cancelled',
    'shift',
    v_shift.id::text,
    jsonb_build_object(
      'shift_number', v_shift.shift_number,
      'reason', nullif(trim(p_reason), '')
    )
  );
end;
$$;

revoke all on function public.cancel_shift (uuid, uuid, text) from public;
grant execute on function public.cancel_shift (uuid, uuid, text) to authenticated;