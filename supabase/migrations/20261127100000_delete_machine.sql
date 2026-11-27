-- Allow station managers to remove a pump machine before it has shift history.

create or replace function public.delete_machine (
  p_organisation_id uuid,
  p_station_id uuid,
  p_machine_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_machine public.machines%rowtype;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised';
  end if;

  select * into v_machine
  from public.machines
  where id = p_machine_id
    and organisation_id = p_organisation_id
    and station_id = p_station_id;

  if not found then
    raise exception 'Machine not found';
  end if;

  if exists (
    select 1
    from public.shift_machine_assignments sma
    where sma.machine_id = p_machine_id
      and sma.organisation_id = p_organisation_id
  ) or exists (
    select 1
    from public.shift_nozzle_assignments sna
    where sna.machine_id = p_machine_id
      and sna.organisation_id = p_organisation_id
  ) then
    raise exception 'Cannot delete a machine that has shift history';
  end if;

  delete from public.machines
  where id = p_machine_id;
end;
$$;

revoke all on function public.delete_machine (uuid, uuid, uuid) from public;
grant execute on function public.delete_machine (uuid, uuid, uuid) to authenticated;