-- Opening debt recorded when a station first goes live (stock value comes from tank dip readings).

alter table public.stations
add column if not exists opening_supplier_debt_kes numeric(18, 2) not null default 0
check (opening_supplier_debt_kes >= 0),
add column if not exists opening_customer_debt_kes numeric(18, 2) not null default 0
check (opening_customer_debt_kes >= 0),
add column if not exists opening_balances_recorded_at timestamptz;

create or replace function public.record_station_opening_balances (
  p_organisation_id uuid,
  p_station_id uuid,
  p_supplier_debt_kes numeric default 0,
  p_customer_debt_kes numeric default 0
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

  if not private.has_org_permission (p_organisation_id, 'stations.update') then
    raise exception 'Not authorised';
  end if;

  if not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  if not exists (
    select 1 from public.tanks t
    where t.station_id = p_station_id and t.organisation_id = p_organisation_id
  ) then
    raise exception 'Add at least one tank with opening stock before finishing setup';
  end if;

  if coalesce(p_supplier_debt_kes, 0) < 0 or coalesce(p_customer_debt_kes, 0) < 0 then
    raise exception 'Debt amounts must be non-negative';
  end if;

  update public.stations
  set
    opening_supplier_debt_kes = coalesce(p_supplier_debt_kes, 0),
    opening_customer_debt_kes = coalesce(p_customer_debt_kes, 0),
    opening_balances_recorded_at = coalesce(opening_balances_recorded_at, now()),
    updated_at = now()
  where id = p_station_id and organisation_id = p_organisation_id;

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id, metadata)
  values (
    p_organisation_id,
    p_station_id,
    auth.uid (),
    'station.opening_balances_recorded',
    'station',
    p_station_id::text,
    jsonb_build_object(
      'opening_supplier_debt_kes', coalesce(p_supplier_debt_kes, 0),
      'opening_customer_debt_kes', coalesce(p_customer_debt_kes, 0)
    )
  );
end;
$$;

revoke all on function public.record_station_opening_balances (uuid, uuid, numeric, numeric) from public;
grant execute on function public.record_station_opening_balances (uuid, uuid, numeric, numeric) to authenticated;

-- Stations that already had tanks keep working without forcing the wizard.
update public.stations s
set opening_balances_recorded_at = coalesce(s.opening_balances_recorded_at, s.created_at)
where s.opening_balances_recorded_at is null
  and exists (
    select 1 from public.tanks t where t.station_id = s.id
  );