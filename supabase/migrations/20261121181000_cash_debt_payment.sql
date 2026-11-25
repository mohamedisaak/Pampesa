-- Cash collected against an old debt stays out of the M-Pesa fuel formula
-- and is added to the cash the attendant is expected to hand over.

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
    when 'cash_debt_payment' then 'in'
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
    coalesce(sum(amount) filter (where kind = 'cash_debt_payment'), 0),
    coalesce(sum(amount) filter (where kind = 'reversal' and direction = 'out'), 0),
    coalesce(sum(amount) filter (where kind = 'reversal' and direction = 'in'), 0)
  into v_w, v_f, v_i, v_d, v_a, v_cash_debt, v_rev_out, v_rev_in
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
    -- Cash collected for old debt is in the drawer, and is not M-Pesa fuel.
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
