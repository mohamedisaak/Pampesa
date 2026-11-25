-- Phase 4: official shift reconciliation.
-- Totals are calculated here from readings and the till ledger.
-- Clients can record inputs and request a calculation. They cannot submit their own totals.

create type public.till_movement_kind as enum (
  'withdrawal',
  'fee',
  'non_sales_receipt',
  'debt_payment',
  'other_incoming',
  'reversal'
);

create type public.reconciliation_outcome as enum (
  'incomplete',
  'balanced',
  'shortage',
  'surplus'
);

-- ---------------------------------------------------------------------------
-- Inputs
-- ---------------------------------------------------------------------------
create table public.shift_meter_segments (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  shift_nozzle_assignment_id uuid not null references public.shift_nozzle_assignments (id) on delete cascade,
  segment_index smallint not null check (segment_index >= 1),
  opening_reading numeric(18, 3) not null check (opening_reading >= 0),
  closing_reading numeric(18, 3) not null check (closing_reading >= 0),
  selling_price numeric(18, 4) not null check (selling_price >= 0),
  created_at timestamptz not null default now(),
  unique (shift_nozzle_assignment_id, segment_index)
);

create table public.shift_till_movements (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  kind public.till_movement_kind not null,
  direction text not null check (direction in ('in', 'out')),
  amount numeric(18, 2) not null check (amount > 0),
  note text,
  client_mutation_id text,
  created_at timestamptz not null default now()
);

create unique index shift_till_movements_client_mutation_idx
on public.shift_till_movements (shift_id, client_mutation_id)
where client_mutation_id is not null;

create table public.shift_credit_sales (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  amount numeric(18, 2) not null check (amount > 0),
  litres numeric(18, 3) not null check (litres >= 0),
  customer_label text,
  client_mutation_id text,
  created_at timestamptz not null default now()
);

create unique index shift_credit_sales_client_mutation_idx
on public.shift_credit_sales (shift_id, client_mutation_id)
where client_mutation_id is not null;

create table public.shift_other_payments (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  method text not null,
  amount numeric(18, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Official result
-- ---------------------------------------------------------------------------
create table public.shift_reconciliations (
  id uuid primary key default gen_random_uuid (),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  shift_id uuid not null unique references public.shifts (id) on delete cascade,
  total_litres numeric(18, 3) not null default 0,
  total_fuel_sales numeric(18, 2),
  mpesa_fuel_collections numeric(18, 2),
  withdrawals_total numeric(18, 2) not null default 0,
  fees_total numeric(18, 2) not null default 0,
  debt_payments_total numeric(18, 2) not null default 0,
  non_sales_receipts_total numeric(18, 2) not null default 0,
  credit_sales numeric(18, 2) not null default 0,
  other_non_cash numeric(18, 2) not null default 0,
  expected_cash numeric(18, 2),
  actual_cash_count numeric(18, 2),
  cash_variance numeric(18, 2),
  outcome public.reconciliation_outcome not null default 'incomplete',
  flags text[] not null default '{}',
  inventory_applied boolean not null default false,
  calculated_at timestamptz not null default now(),
  calculated_by uuid references auth.users (id)
);

create table public.shift_reconciliation_lines (
  id uuid primary key default gen_random_uuid (),
  reconciliation_id uuid not null references public.shift_reconciliations (id) on delete cascade,
  shift_nozzle_assignment_id uuid references public.shift_nozzle_assignments (id) on delete set null,
  fuel_product_id uuid references public.fuel_products (id),
  tank_id uuid references public.tanks (id),
  litres numeric(18, 3) not null,
  selling_price numeric(18, 4) not null,
  sales_value numeric(18, 2) not null,
  included boolean not null default true
);

-- ---------------------------------------------------------------------------
-- Editable shifts include a reopened shift
-- ---------------------------------------------------------------------------
create or replace function private.assert_shift_open (p_shift_id uuid)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts%rowtype;
begin
  select * into v_shift from public.shifts where id = p_shift_id;
  if not found then
    raise exception 'Shift not found';
  end if;
  if v_shift.status not in ('open', 'reopened') then
    raise exception 'Shift is not open';
  end if;
  return v_shift;
end;
$$;

create or replace function private.clear_shift_reconciliation (p_shift_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.shift_reconciliations
    where shift_id = p_shift_id and inventory_applied
  ) then
    raise exception 'Shift stock has been posted. Reopen the shift before changing it';
  end if;

  delete from public.shift_reconciliations where shift_id = p_shift_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Record inputs
-- ---------------------------------------------------------------------------
create or replace function public.record_assignment_closing (
  p_organisation_id uuid,
  p_assignment_id uuid,
  p_closing_reading numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.shift_nozzle_assignments;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised to close a shift';
  end if;

  select * into v_row
  from public.shift_nozzle_assignments
  where id = p_assignment_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Nozzle assignment not found';
  end if;

  perform private.assert_shift_open (v_row.shift_id);

  if p_closing_reading < v_row.opening_reading then
    raise exception 'Closing reading cannot be less than opening reading';
  end if;

  perform private.clear_shift_reconciliation (v_row.shift_id);

  delete from public.shift_meter_segments
  where shift_nozzle_assignment_id = v_row.id;

  update public.shift_nozzle_assignments
  set closing_reading = p_closing_reading, updated_at = now()
  where id = v_row.id;

  insert into public.shift_readings (
    organisation_id, station_id, shift_id, nozzle_id, shift_nozzle_assignment_id,
    reading_type, reading_value, recorded_by
  )
  values (
    v_row.organisation_id, v_row.station_id, v_row.shift_id, v_row.nozzle_id, v_row.id,
    'closing', p_closing_reading, auth.uid ()
  );
end;
$$;

revoke all on function public.record_assignment_closing (uuid, uuid, numeric) from public;
grant execute on function public.record_assignment_closing (uuid, uuid, numeric) to authenticated;

create or replace function public.record_meter_segments (
  p_organisation_id uuid,
  p_assignment_id uuid,
  p_segments jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.shift_nozzle_assignments;
  v_segment jsonb;
  v_index integer := 0;
  v_opening numeric;
  v_closing numeric;
  v_price numeric;
  v_prev_closing numeric;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised to close a shift';
  end if;
  if jsonb_typeof(p_segments) <> 'array' or jsonb_array_length(p_segments) < 1 then
    raise exception 'At least one meter segment is required';
  end if;

  select * into v_row
  from public.shift_nozzle_assignments
  where id = p_assignment_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Nozzle assignment not found';
  end if;

  perform private.assert_shift_open (v_row.shift_id);
  perform private.clear_shift_reconciliation (v_row.shift_id);

  delete from public.shift_meter_segments where shift_nozzle_assignment_id = v_row.id;

  for v_segment in select value from jsonb_array_elements(p_segments)
  loop
    v_index := v_index + 1;
    v_opening := (v_segment ->> 'opening')::numeric;
    v_closing := (v_segment ->> 'closing')::numeric;
    v_price := (v_segment ->> 'price')::numeric;

    if v_opening is null or v_closing is null or v_price is null then
      raise exception 'Each segment needs an opening, closing, and price';
    end if;
    if v_closing < v_opening then
      raise exception 'Closing reading cannot be less than opening reading';
    end if;
    if v_price < 0 then
      raise exception 'Selling price cannot be negative';
    end if;
    if v_index = 1 and v_opening <> v_row.opening_reading then
      raise exception 'The first segment must start at the opening reading';
    end if;
    if v_index > 1 and v_opening <> v_prev_closing then
      raise exception 'Meter segments must meet at the boundary reading';
    end if;

    insert into public.shift_meter_segments (
      organisation_id, station_id, shift_id, shift_nozzle_assignment_id,
      segment_index, opening_reading, closing_reading, selling_price
    )
    values (
      v_row.organisation_id, v_row.station_id, v_row.shift_id, v_row.id,
      v_index, v_opening, v_closing, v_price
    );

    if v_index > 1 then
      insert into public.shift_readings (
        organisation_id, station_id, shift_id, nozzle_id, shift_nozzle_assignment_id,
        reading_type, reading_value, recorded_by, notes
      )
      values (
        v_row.organisation_id, v_row.station_id, v_row.shift_id, v_row.nozzle_id, v_row.id,
        'price_boundary', v_opening, auth.uid (), 'Price ' || v_price::text
      );
    end if;

    v_prev_closing := v_closing;
  end loop;

  update public.shift_nozzle_assignments
  set closing_reading = v_prev_closing, updated_at = now()
  where id = v_row.id;

  insert into public.shift_readings (
    organisation_id, station_id, shift_id, nozzle_id, shift_nozzle_assignment_id,
    reading_type, reading_value, recorded_by
  )
  values (
    v_row.organisation_id, v_row.station_id, v_row.shift_id, v_row.nozzle_id, v_row.id,
    'closing', v_prev_closing, auth.uid ()
  );
end;
$$;

revoke all on function public.record_meter_segments (uuid, uuid, jsonb) from public;
grant execute on function public.record_meter_segments (uuid, uuid, jsonb) to authenticated;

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

  v_shift := private.assert_shift_open (p_shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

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

revoke all on function public.record_till_movement (uuid, uuid, public.till_movement_kind, numeric, text, text, text) from public;
grant execute on function public.record_till_movement (uuid, uuid, public.till_movement_kind, numeric, text, text, text) to authenticated;

create or replace function public.delete_shift_till_movement (
  p_organisation_id uuid,
  p_movement_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.shift_till_movements;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised';
  end if;

  select * into v_row
  from public.shift_till_movements
  where id = p_movement_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Till movement not found';
  end if;

  perform private.assert_shift_open (v_row.shift_id);
  perform private.clear_shift_reconciliation (v_row.shift_id);
  delete from public.shift_till_movements where id = v_row.id;
end;
$$;

revoke all on function public.delete_shift_till_movement (uuid, uuid) from public;
grant execute on function public.delete_shift_till_movement (uuid, uuid) to authenticated;

create or replace function public.record_shift_credit (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_amount numeric,
  p_litres numeric,
  p_customer_label text default null,
  p_client_mutation_id text default null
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
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Credit amount must be positive';
  end if;
  if p_litres is null or p_litres < 0 then
    raise exception 'Credit litres cannot be negative';
  end if;

  v_shift := private.assert_shift_open (p_shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  begin
    insert into public.shift_credit_sales (
      organisation_id, station_id, shift_id, amount, litres, customer_label, client_mutation_id
    )
    values (
      v_shift.organisation_id, v_shift.station_id, v_shift.id,
      p_amount, p_litres, nullif(trim(p_customer_label), ''), nullif(trim(p_client_mutation_id), '')
    )
    returning id into v_id;
  exception
    when unique_violation then
      raise exception 'Duplicate offline transaction';
  end;

  return v_id;
end;
$$;

revoke all on function public.record_shift_credit (uuid, uuid, numeric, numeric, text, text) from public;
grant execute on function public.record_shift_credit (uuid, uuid, numeric, numeric, text, text) to authenticated;

create or replace function public.record_shift_other_payment (
  p_organisation_id uuid,
  p_shift_id uuid,
  p_amount numeric,
  p_method text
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
  if not private.has_org_permission (p_organisation_id, 'shifts.close') then
    raise exception 'Not authorised';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;
  if nullif(trim(p_method), '') is null then
    raise exception 'Name the other payment method';
  end if;

  v_shift := private.assert_shift_open (p_shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  insert into public.shift_other_payments (organisation_id, station_id, shift_id, method, amount)
  values (v_shift.organisation_id, v_shift.station_id, v_shift.id, trim(p_method), p_amount)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_shift_other_payment (uuid, uuid, numeric, text) from public;
grant execute on function public.record_shift_other_payment (uuid, uuid, numeric, text) to authenticated;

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

  v_shift := private.assert_shift_open (p_shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  update public.shifts
  set
    closing_m_pesa_balance = p_closing_m_pesa_balance,
    closing_cash_count = p_actual_cash_count,
    updated_at = now()
  where id = v_shift.id;
end;
$$;

revoke all on function public.set_shift_closing_balances (uuid, uuid, numeric, numeric) from public;
grant execute on function public.set_shift_closing_balances (uuid, uuid, numeric, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- Calculate and persist. The caller sends no totals.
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
  v_credit numeric := 0;
  v_other numeric := 0;
  v_mpesa numeric;
  v_expected numeric;
  v_variance numeric;
  v_outcome public.reconciliation_outcome := 'incomplete';
  v_price_changed boolean;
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
        select *
        from public.shift_meter_segments s
        where s.shift_nozzle_assignment_id = v_assignment.id
        order by s.segment_index
      loop
        if v_segment.closing_reading < v_segment.opening_reading then
          raise exception 'Closing reading cannot be less than opening reading';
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

  select
    coalesce(sum(amount) filter (where kind = 'withdrawal'), 0),
    coalesce(sum(amount) filter (where kind = 'fee'), 0),
    coalesce(sum(amount) filter (where kind = 'non_sales_receipt'), 0),
    coalesce(sum(amount) filter (where kind = 'debt_payment'), 0),
    coalesce(sum(amount) filter (where kind = 'other_incoming'), 0),
    coalesce(sum(amount) filter (where kind = 'reversal' and direction = 'out'), 0),
    coalesce(sum(amount) filter (where kind = 'reversal' and direction = 'in'), 0)
  into v_w, v_f, v_i, v_d, v_a, v_rev_out, v_rev_in
  from public.shift_till_movements
  where shift_id = v_shift.id;

  select coalesce(sum(amount), 0) into v_credit
  from public.shift_credit_sales where shift_id = v_shift.id;

  select coalesce(sum(amount), 0) into v_other
  from public.shift_other_payments where shift_id = v_shift.id;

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
    v_expected := round(v_total_sales - v_mpesa - v_credit - v_other, 2);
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
    'flags', to_jsonb(v_flags)
  );
end;
$$;

revoke all on function public.reconcile_shift (uuid, uuid) from public;
grant execute on function public.reconcile_shift (uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Submit, approve, lock, reopen
-- ---------------------------------------------------------------------------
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

revoke all on function public.submit_shift (uuid, uuid) from public;
grant execute on function public.submit_shift (uuid, uuid) to authenticated;

create or replace function public.approve_shift (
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
  v_outcome public.reconciliation_outcome;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.approve') then
    raise exception 'Not authorised';
  end if;

  select * into v_shift from public.shifts where id = p_shift_id and organisation_id = p_organisation_id;
  if not found then
    raise exception 'Shift not found';
  end if;
  if v_shift.status <> 'submitted' then
    raise exception 'Cannot move a shift from % to approved', v_shift.status;
  end if;

  select outcome into v_outcome from public.shift_reconciliations where shift_id = v_shift.id;
  if v_outcome is null then
    raise exception 'Calculate the shift before approving it';
  end if;
  if v_outcome = 'incomplete' then
    raise exception 'Resolve the shift flags before approval';
  end if;

  update public.shifts
  set status = 'approved', approved_at = now(), approved_by = auth.uid (), updated_at = now()
  where id = v_shift.id;
end;
$$;

revoke all on function public.approve_shift (uuid, uuid) from public;
grant execute on function public.approve_shift (uuid, uuid) to authenticated;

create or replace function public.lock_shift (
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
  v_rec public.shift_reconciliations;
  v_line record;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.approve') then
    raise exception 'Not authorised';
  end if;

  select * into v_shift from public.shifts where id = p_shift_id and organisation_id = p_organisation_id;
  if not found then
    raise exception 'Shift not found';
  end if;
  if v_shift.status <> 'approved' then
    raise exception 'Cannot move a shift from % to locked', v_shift.status;
  end if;

  select * into v_rec from public.shift_reconciliations where shift_id = v_shift.id;
  if not found then
    raise exception 'Calculate the shift before locking it';
  end if;

  if not v_rec.inventory_applied then
    for v_line in
      select tank_id, sum(litres) as litres
      from public.shift_reconciliation_lines
      where reconciliation_id = v_rec.id and included and tank_id is not null
      group by tank_id
    loop
      if (
        select current_stock_litres from public.tanks where id = v_line.tank_id
      ) < v_line.litres then
        raise exception 'Tank stock cannot cover the litres dispensed on this shift';
      end if;

      update public.tanks
      set current_stock_litres = current_stock_litres - v_line.litres, updated_at = now()
      where id = v_line.tank_id;
    end loop;

    update public.shift_reconciliations
    set inventory_applied = true
    where id = v_rec.id;
  end if;

  update public.shifts set status = 'locked', updated_at = now() where id = v_shift.id;

  insert into public.audit_logs (organisation_id, station_id, actor_user_id, action, target_type, target_id)
  values (v_shift.organisation_id, v_shift.station_id, auth.uid (), 'shift.locked', 'shift', v_shift.id::text);
end;
$$;

revoke all on function public.lock_shift (uuid, uuid) from public;
grant execute on function public.lock_shift (uuid, uuid) to authenticated;

create or replace function public.reopen_shift (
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
  v_rec public.shift_reconciliations;
  v_line record;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'shifts.reopen') then
    raise exception 'Not authorised';
  end if;

  select * into v_shift from public.shifts where id = p_shift_id and organisation_id = p_organisation_id;
  if not found then
    raise exception 'Shift not found';
  end if;
  if v_shift.status not in ('approved', 'locked') then
    raise exception 'Cannot move a shift from % to open', v_shift.status;
  end if;

  if exists (
    select 1 from public.shifts
    where station_id = v_shift.station_id
      and employee_id = v_shift.employee_id
      and status = 'open'
      and id <> v_shift.id
  ) then
    raise exception 'Concurrent shift conflict';
  end if;

  select * into v_rec from public.shift_reconciliations where shift_id = v_shift.id;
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

    update public.shift_reconciliations set inventory_applied = false where id = v_rec.id;
  end if;

  update public.shifts
  set status = 'open', approved_at = null, approved_by = null, updated_at = now()
  where id = v_shift.id;
end;
$$;

revoke all on function public.reopen_shift (uuid, uuid) from public;
grant execute on function public.reopen_shift (uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: members can read. Writes go through the functions above.
-- ---------------------------------------------------------------------------
alter table public.shift_meter_segments enable row level security;
alter table public.shift_till_movements enable row level security;
alter table public.shift_credit_sales enable row level security;
alter table public.shift_other_payments enable row level security;
alter table public.shift_reconciliations enable row level security;
alter table public.shift_reconciliation_lines enable row level security;

create policy shift_meter_segments_select on public.shift_meter_segments
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_till_movements_select on public.shift_till_movements
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_credit_sales_select on public.shift_credit_sales
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_other_payments_select on public.shift_other_payments
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_reconciliations_select on public.shift_reconciliations
for select to authenticated
using (private.is_active_org_member (organisation_id));

create policy shift_reconciliation_lines_select on public.shift_reconciliation_lines
for select to authenticated
using (
  exists (
    select 1 from public.shift_reconciliations r
    where r.id = reconciliation_id
      and private.is_active_org_member (r.organisation_id)
  )
);
