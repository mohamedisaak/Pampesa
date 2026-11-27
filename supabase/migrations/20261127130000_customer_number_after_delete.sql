-- Fix auto customer codes: use next number after max (C00001 style), not row count.
-- After deleting a customer, re-adding without a manual code no longer collides.

create or replace function public.create_customer (
  p_organisation_id uuid,
  p_name text,
  p_customer_number text default null,
  p_station_id uuid default null,
  p_business_name text default null,
  p_phone text default null,
  p_vehicle_registration text default null,
  p_credit_limit numeric default 0,
  p_payment_terms text default null,
  p_vehicle_registrations text[] default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_number text;
  v_seq integer;
  v_regs text[];
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'credit.create') then
    raise exception 'Not authorised';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Customer name is required';
  end if;
  if p_credit_limit is null or p_credit_limit < 0 then
    raise exception 'Credit limit must be non-negative';
  end if;

  if p_station_id is not null and not exists (
    select 1 from public.stations s
    where s.id = p_station_id and s.organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  v_number := nullif(trim(p_customer_number), '');
  if v_number is null then
    select coalesce(
      max(
        case
          when customer_number ~* '^c[0-9]+$' then
            substring(customer_number from '[0-9]+$')::integer
        end
      ),
      0
    ) + 1 into v_seq
    from public.customers
    where organisation_id = p_organisation_id;

    v_number := 'C' || lpad(v_seq::text, 5, '0');
  elsif exists (
    select 1
    from public.customers c
    where c.organisation_id = p_organisation_id and c.customer_number = v_number
  ) then
    raise exception 'Customer code % is already in use. Choose another code or leave it blank for auto-numbering.', v_number;
  end if;

  insert into public.customers (
    organisation_id, station_id, customer_number, name, business_name, phone,
    vehicle_registration, credit_limit, payment_terms
  )
  values (
    p_organisation_id, p_station_id, v_number, trim(p_name),
    nullif(trim(p_business_name), ''), nullif(trim(p_phone), ''),
    private.normalize_vehicle_registration (p_vehicle_registration), p_credit_limit,
    nullif(trim(p_payment_terms), '')
  )
  returning id into v_id;

  v_regs := coalesce(p_vehicle_registrations, array[]::text[]);
  if p_vehicle_registration is not null and trim(p_vehicle_registration) <> '' then
    v_regs := v_regs || array[p_vehicle_registration];
  end if;

  perform private.insert_customer_vehicles (p_organisation_id, v_id, v_regs);

  return v_id;
end;
$$;