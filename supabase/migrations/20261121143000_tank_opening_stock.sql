-- Opening dip-stick stock on tanks (litres in tank when station goes live on Pampesa).

alter table public.tanks
add column opening_stock_litres numeric(18, 3) not null default 0 check (opening_stock_litres >= 0),
add column current_stock_litres numeric(18, 3) not null default 0 check (current_stock_litres >= 0);

alter table public.tanks
add constraint tanks_stock_within_capacity
check (
  opening_stock_litres <= capacity_litres
  and current_stock_litres <= capacity_litres
);

drop function if exists public.create_tank (uuid, uuid, text, uuid, numeric);

create or replace function public.create_tank (
  p_organisation_id uuid,
  p_station_id uuid,
  p_tank_number text,
  p_fuel_product_id uuid,
  p_capacity_litres numeric,
  p_opening_stock_litres numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'inventory.adjust') then
    raise exception 'Not authorised';
  end if;

  if p_capacity_litres <= 0 then
    raise exception 'Capacity must be positive';
  end if;

  if p_opening_stock_litres < 0 then
    raise exception 'Opening dip reading must be non-negative';
  end if;

  if p_opening_stock_litres > p_capacity_litres then
    raise exception 'Opening stock cannot exceed tank capacity';
  end if;

  insert into public.tanks (
    organisation_id,
    station_id,
    tank_number,
    fuel_product_id,
    capacity_litres,
    opening_stock_litres,
    current_stock_litres
  )
  values (
    p_organisation_id,
    p_station_id,
    trim(p_tank_number),
    p_fuel_product_id,
    p_capacity_litres,
    p_opening_stock_litres,
    p_opening_stock_litres
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_tank (uuid, uuid, text, uuid, numeric, numeric) from public;
grant execute on function public.create_tank (uuid, uuid, text, uuid, numeric, numeric) to authenticated;

create or replace function public.set_tank_opening_stock (
  p_organisation_id uuid,
  p_tank_id uuid,
  p_opening_stock_litres numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tank public.tanks%rowtype;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if not private.has_org_permission (p_organisation_id, 'inventory.adjust') then
    raise exception 'Not authorised';
  end if;

  select * into v_tank from public.tanks where id = p_tank_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Tank not found';
  end if;

  if p_opening_stock_litres < 0 then
    raise exception 'Opening dip reading must be non-negative';
  end if;

  if p_opening_stock_litres > v_tank.capacity_litres then
    raise exception 'Opening stock cannot exceed tank capacity';
  end if;

  update public.tanks
  set
    opening_stock_litres = p_opening_stock_litres,
    current_stock_litres = p_opening_stock_litres,
    updated_at = now()
  where id = p_tank_id;
end;
$$;

revoke all on function public.set_tank_opening_stock (uuid, uuid, numeric) from public;
grant execute on function public.set_tank_opening_stock (uuid, uuid, numeric) to authenticated;