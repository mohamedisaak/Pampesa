-- Phase 6: Fuel deliveries, tank transfers, adjustments, shift dip readings.

create type public.tank_movement_kind as enum (
  'delivery',
  'transfer_in',
  'transfer_out',
  'adjustment'
);

-- ---------------------------------------------------------------------------
-- Tank movement ledger (updates tanks.current_stock_litres when posted)
-- ---------------------------------------------------------------------------
create table public.tank_movements (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  tank_id uuid not null references public.tanks (id) on delete restrict,
  kind public.tank_movement_kind not null,
  litres_delta numeric(18, 3) not null check (litres_delta <> 0),
  transfer_group_id uuid,
  counterparty_tank_id uuid references public.tanks (id) on delete set null,
  delivery_reference text,
  note text,
  recorded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index tank_movements_tank_created_idx on public.tank_movements (tank_id, created_at);
create index tank_movements_station_created_idx on public.tank_movements (station_id, created_at);

-- ---------------------------------------------------------------------------
-- Dip readings at shift close (per tank, per attendant shift)
-- ---------------------------------------------------------------------------
create table public.shift_tank_dips (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  tank_id uuid not null references public.tanks (id) on delete cascade,
  opening_dip numeric(18, 3) not null check (opening_dip >= 0),
  closing_dip numeric(18, 3) check (closing_dip is null or closing_dip >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shift_id, tank_id)
);

create trigger shift_tank_dips_set_updated_at
before update on public.shift_tank_dips
for each row
execute function public.set_updated_at ();

-- ---------------------------------------------------------------------------
-- Apply stock change with capacity guard
-- ---------------------------------------------------------------------------
create or replace function private.apply_tank_litres_delta (
  p_tank_id uuid,
  p_delta numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tank public.tanks%rowtype;
  v_next numeric;
begin
  select * into v_tank from public.tanks where id = p_tank_id for update;
  if not found then
    raise exception 'Tank not found';
  end if;

  v_next := v_tank.current_stock_litres + p_delta;
  if v_next < 0 then
    raise exception 'Tank stock cannot go below zero';
  end if;
  if v_next > v_tank.capacity_litres then
    raise exception 'Tank stock cannot exceed capacity';
  end if;

  update public.tanks
  set current_stock_litres = v_next, updated_at = now()
  where id = p_tank_id;
end;
$$;

revoke all on function private.apply_tank_litres_delta (uuid, numeric) from public;
grant execute on function private.apply_tank_litres_delta (uuid, numeric) to authenticated, service_role;

create or replace function private.tank_movements_delta_since (
  p_tank_id uuid,
  p_since timestamptz
)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(litres_delta), 0)::numeric(18, 3)
  from public.tank_movements
  where tank_id = p_tank_id
    and created_at >= p_since;
$$;

revoke all on function private.tank_movements_delta_since (uuid, timestamptz) from public;
grant execute on function private.tank_movements_delta_since (uuid, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.record_fuel_delivery (
  p_organisation_id uuid,
  p_station_id uuid,
  p_tank_id uuid,
  p_litres numeric,
  p_reference text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tank public.tanks%rowtype;
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'inventory.receive_delivery') then
    raise exception 'Not authorised';
  end if;
  if p_litres is null or p_litres <= 0 then
    raise exception 'Litres must be positive';
  end if;

  select * into v_tank
  from public.tanks
  where id = p_tank_id
    and organisation_id = p_organisation_id
    and station_id = p_station_id;

  if not found then
    raise exception 'Tank not found';
  end if;

  perform private.apply_tank_litres_delta (p_tank_id, p_litres);

  insert into public.tank_movements (
    organisation_id, station_id, tank_id, kind, litres_delta,
    delivery_reference, note, recorded_by
  )
  values (
    p_organisation_id, p_station_id, p_tank_id, 'delivery', p_litres,
    nullif(trim(p_reference), ''), nullif(trim(p_note), ''), auth.uid ()
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_fuel_delivery (uuid, uuid, uuid, numeric, text, text) from public;
grant execute on function public.record_fuel_delivery (uuid, uuid, uuid, numeric, text, text) to authenticated;

create or replace function public.record_tank_transfer (
  p_organisation_id uuid,
  p_station_id uuid,
  p_from_tank_id uuid,
  p_to_tank_id uuid,
  p_litres numeric,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.tanks%rowtype;
  v_to public.tanks%rowtype;
  v_group uuid := gen_random_uuid ();
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'inventory.adjust') then
    raise exception 'Not authorised';
  end if;
  if p_from_tank_id = p_to_tank_id then
    raise exception 'Choose two different tanks';
  end if;
  if p_litres is null or p_litres <= 0 then
    raise exception 'Litres must be positive';
  end if;

  select * into v_from
  from public.tanks
  where id = p_from_tank_id
    and organisation_id = p_organisation_id
    and station_id = p_station_id;
  if not found then
    raise exception 'Source tank not found';
  end if;

  select * into v_to
  from public.tanks
  where id = p_to_tank_id
    and organisation_id = p_organisation_id
    and station_id = p_station_id;
  if not found then
    raise exception 'Destination tank not found';
  end if;

  if v_from.fuel_product_id is distinct from v_to.fuel_product_id then
    raise exception 'Transfers must be between tanks with the same fuel product';
  end if;

  perform private.apply_tank_litres_delta (p_from_tank_id, -p_litres);
  perform private.apply_tank_litres_delta (p_to_tank_id, p_litres);

  insert into public.tank_movements (
    organisation_id, station_id, tank_id, kind, litres_delta,
    transfer_group_id, counterparty_tank_id, note, recorded_by
  )
  values
    (
      p_organisation_id, p_station_id, p_from_tank_id, 'transfer_out', -p_litres,
      v_group, p_to_tank_id, nullif(trim(p_note), ''), auth.uid ()
    ),
    (
      p_organisation_id, p_station_id, p_to_tank_id, 'transfer_in', p_litres,
      v_group, p_from_tank_id, nullif(trim(p_note), ''), auth.uid ()
    );

  return v_group;
end;
$$;

revoke all on function public.record_tank_transfer (uuid, uuid, uuid, uuid, numeric, text) from public;
grant execute on function public.record_tank_transfer (uuid, uuid, uuid, uuid, numeric, text) to authenticated;

create or replace function public.record_tank_adjustment (
  p_organisation_id uuid,
  p_station_id uuid,
  p_tank_id uuid,
  p_litres_delta numeric,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tank public.tanks%rowtype;
  v_id uuid;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'inventory.adjust') then
    raise exception 'Not authorised';
  end if;
  if p_litres_delta is null or p_litres_delta = 0 then
    raise exception 'Adjustment litres cannot be zero';
  end if;

  select * into v_tank
  from public.tanks
  where id = p_tank_id
    and organisation_id = p_organisation_id
    and station_id = p_station_id;

  if not found then
    raise exception 'Tank not found';
  end if;

  perform private.apply_tank_litres_delta (p_tank_id, p_litres_delta);

  insert into public.tank_movements (
    organisation_id, station_id, tank_id, kind, litres_delta, note, recorded_by
  )
  values (
    p_organisation_id, p_station_id, p_tank_id, 'adjustment', p_litres_delta,
    nullif(trim(p_reason), ''), auth.uid ()
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_tank_adjustment (uuid, uuid, uuid, numeric, text) from public;
grant execute on function public.record_tank_adjustment (uuid, uuid, uuid, numeric, text) to authenticated;

create or replace function public.record_shift_tank_dip (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_tank_id uuid,
  p_opening_dip numeric,
  p_closing_dip numeric default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_tank public.tanks%rowtype;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised';
  end if;

  v_shift := private.assert_shift_open (p_shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  select * into v_tank
  from public.tanks
  where id = p_tank_id
    and organisation_id = p_organisation_id
    and station_id = v_shift.station_id;

  if not found then
    raise exception 'Tank not found';
  end if;

  if p_opening_dip is null or p_opening_dip < 0 then
    raise exception 'Opening dip must be non-negative';
  end if;
  if p_opening_dip > v_tank.capacity_litres then
    raise exception 'Opening dip cannot exceed tank capacity';
  end if;
  if p_closing_dip is not null and (p_closing_dip < 0 or p_closing_dip > v_tank.capacity_litres) then
    raise exception 'Closing dip must be within tank capacity';
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  insert into public.shift_tank_dips (
    organisation_id, station_id, shift_id, tank_id, opening_dip, closing_dip
  )
  values (
    v_shift.organisation_id, v_shift.station_id, v_shift.id, p_tank_id,
    p_opening_dip, p_closing_dip
  )
  on conflict (shift_id, tank_id) do update
  set
    opening_dip = excluded.opening_dip,
    closing_dip = excluded.closing_dip,
    updated_at = now();
end;
$$;

revoke all on function public.record_shift_tank_dip (uuid, uuid, uuid, numeric, numeric) from public;
grant execute on function public.record_shift_tank_dip (uuid, uuid, uuid, numeric, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- Reconciliation: tank variance when dip readings exist
-- ---------------------------------------------------------------------------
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

  v_shift := private.assert_shift_open (p_shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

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

revoke all on function public.reconcile_shift (uuid, uuid) from public;
grant execute on function public.reconcile_shift (uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.tank_movements enable row level security;
alter table public.shift_tank_dips enable row level security;

create policy tank_movements_select on public.tank_movements
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_tank_dips_select on public.shift_tank_dips
for select to authenticated
using (private.is_active_org_member (organisation_id));