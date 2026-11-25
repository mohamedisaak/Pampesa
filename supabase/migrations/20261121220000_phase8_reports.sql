-- Phase 8: Organisation operations report (locked-shift sales, credit, expenses, inventory).

create or replace function public.org_operations_report (
  p_organisation_id uuid,
  p_date_from date,
  p_date_to date,
  p_station_id uuid default null,
  p_intent text default 'view'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from date;
  v_to date;
  v_shift_metrics record;
  v_outcomes record;
  v_by_station jsonb;
  v_expenses jsonb;
  v_credit_total numeric;
  v_top_credit jsonb;
  v_deliveries numeric;
  v_variances jsonb;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;

  if coalesce(p_intent, 'view') = 'export' then
    if not private.has_org_permission (p_organisation_id, 'reports.export') then
      raise exception 'Not authorised to export reports';
    end if;
  elsif not private.has_org_permission (p_organisation_id, 'reports.view') then
    raise exception 'Not authorised';
  end if;

  if p_date_from is null or p_date_to is null then
    raise exception 'Date range is required';
  end if;

  v_from := least(p_date_from, p_date_to);
  v_to := greatest(p_date_from, p_date_to);

  if p_station_id is not null and not exists (
    select 1 from public.stations
    where id = p_station_id and organisation_id = p_organisation_id
  ) then
    raise exception 'Station not found';
  end if;

  select
    count(*)::integer as locked_shifts,
    coalesce(sum(sr.total_litres), 0)::numeric(18, 3) as total_litres,
    coalesce(sum(sr.total_fuel_sales), 0)::numeric(18, 2) as total_fuel_sales,
    coalesce(sum(sr.mpesa_fuel_collections), 0)::numeric(18, 2) as mpesa_fuel,
    coalesce(sum(sr.credit_sales), 0)::numeric(18, 2) as credit_sales,
    coalesce(sum(sr.cash_variance), 0)::numeric(18, 2) as cash_variance_total
  into v_shift_metrics
  from public.shift_reconciliations sr
  join public.shifts sh on sh.id = sr.shift_id
  where sr.organisation_id = p_organisation_id
    and sh.status = 'locked'
    and sh.start_time::date between v_from and v_to
    and (p_station_id is null or sh.station_id = p_station_id);

  select
    count(*) filter (where sr.outcome = 'balanced')::integer as balanced,
    count(*) filter (where sr.outcome = 'shortage')::integer as shortage,
    count(*) filter (where sr.outcome = 'surplus')::integer as surplus,
    count(*) filter (where sr.outcome = 'incomplete')::integer as incomplete
  into v_outcomes
  from public.shift_reconciliations sr
  join public.shifts sh on sh.id = sr.shift_id
  where sr.organisation_id = p_organisation_id
    and sh.status = 'locked'
    and sh.start_time::date between v_from and v_to
    and (p_station_id is null or sh.station_id = p_station_id);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'station_id', st.id,
        'station_name', st.name,
        'station_code', st.station_code,
        'locked_shifts', agg.locked_shifts,
        'total_litres', to_char(agg.total_litres, 'FM999999999990.000'),
        'total_fuel_sales', to_char(agg.total_fuel_sales, 'FM999999999990.00'),
        'cash_variance_total', to_char(agg.cash_variance_total, 'FM999999999990.00')
      )
      order by st.name
    ),
    '[]'::jsonb
  )
  into v_by_station
  from (
    select
      sh.station_id,
      count(*)::integer as locked_shifts,
      coalesce(sum(sr.total_litres), 0) as total_litres,
      coalesce(sum(sr.total_fuel_sales), 0) as total_fuel_sales,
      coalesce(sum(sr.cash_variance), 0) as cash_variance_total
    from public.shift_reconciliations sr
    join public.shifts sh on sh.id = sr.shift_id
    where sr.organisation_id = p_organisation_id
      and sh.status = 'locked'
      and sh.start_time::date between v_from and v_to
      and (p_station_id is null or sh.station_id = p_station_id)
    group by sh.station_id
  ) agg
  join public.stations st on st.id = agg.station_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'category_id', c.id,
        'category_name', coalesce(c.name, 'Uncategorised'),
        'pending_amount', to_char(agg.pending_amount, 'FM999999999990.00'),
        'approved_amount', to_char(agg.approved_amount, 'FM999999999990.00'),
        'paid_amount', to_char(agg.paid_amount, 'FM999999999990.00')
      )
      order by coalesce(c.name, 'Uncategorised')
    ),
    '[]'::jsonb
  )
  into v_expenses
  from (
    select
      e.category_id,
      coalesce(sum(e.amount) filter (where e.status = 'pending'), 0) as pending_amount,
      coalesce(sum(e.amount) filter (where e.status = 'approved'), 0) as approved_amount,
      coalesce(sum(e.amount) filter (where e.status = 'paid'), 0) as paid_amount
    from public.expenses e
    where e.organisation_id = p_organisation_id
      and e.expense_date between v_from and v_to
      and (p_station_id is null or e.station_id = p_station_id)
    group by e.category_id
  ) agg
  left join public.expense_categories c on c.id = agg.category_id;

  select coalesce(sum(b.balance), 0)::numeric(18, 2)
  into v_credit_total
  from public.customer_balances b
  where b.organisation_id = p_organisation_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'customer_id', c.id,
        'customer_number', c.customer_number,
        'name', c.name,
        'balance', to_char(b.balance, 'FM999999999990.00')
      )
      order by b.balance desc
    ),
    '[]'::jsonb
  )
  into v_top_credit
  from (
    select customer_id, balance
    from public.customer_balances
    where organisation_id = p_organisation_id and balance > 0
    order by balance desc
    limit 10
  ) b
  join public.customers c on c.id = b.customer_id;

  select coalesce(sum(tm.litres_delta), 0)::numeric(18, 3)
  into v_deliveries
  from public.tank_movements tm
  where tm.organisation_id = p_organisation_id
    and tm.kind = 'delivery'
    and tm.created_at::date between v_from and v_to
    and (p_station_id is null or tm.station_id = p_station_id);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'shift_id', row.shift_id,
        'shift_number', row.shift_number,
        'station_name', row.station_name,
        'shift_date', row.shift_date,
        'outcome', row.outcome,
        'cash_variance', row.cash_variance,
        'total_fuel_sales', row.total_fuel_sales
      )
    ),
    '[]'::jsonb
  )
  into v_variances
  from (
    select
      sh.id as shift_id,
      sh.shift_number,
      st.name as station_name,
      to_char(sh.start_time::date, 'YYYY-MM-DD') as shift_date,
      sr.outcome::text as outcome,
      to_char(sr.cash_variance, 'FM999999999990.00') as cash_variance,
      to_char(sr.total_fuel_sales, 'FM999999999990.00') as total_fuel_sales
    from public.shift_reconciliations sr
    join public.shifts sh on sh.id = sr.shift_id
    join public.stations st on st.id = sh.station_id
    where sr.organisation_id = p_organisation_id
      and sh.status = 'locked'
      and sh.start_time::date between v_from and v_to
      and (p_station_id is null or sh.station_id = p_station_id)
      and sr.outcome in ('shortage', 'surplus')
    order by sh.start_time desc
    limit 25
  ) row;

  return jsonb_build_object(
    'date_from', to_char(v_from, 'YYYY-MM-DD'),
    'date_to', to_char(v_to, 'YYYY-MM-DD'),
    'station_id', p_station_id,
    'sales', jsonb_build_object(
      'locked_shifts', v_shift_metrics.locked_shifts,
      'total_litres', to_char(v_shift_metrics.total_litres, 'FM999999999990.000'),
      'total_fuel_sales', to_char(v_shift_metrics.total_fuel_sales, 'FM999999999990.00'),
      'mpesa_fuel', to_char(v_shift_metrics.mpesa_fuel, 'FM999999999990.00'),
      'credit_sales', to_char(v_shift_metrics.credit_sales, 'FM999999999990.00'),
      'cash_variance_total', to_char(v_shift_metrics.cash_variance_total, 'FM999999999990.00')
    ),
    'outcomes', jsonb_build_object(
      'balanced', v_outcomes.balanced,
      'shortage', v_outcomes.shortage,
      'surplus', v_outcomes.surplus,
      'incomplete', v_outcomes.incomplete
    ),
    'by_station', v_by_station,
    'expenses_by_category', v_expenses,
    'credit', jsonb_build_object(
      'receivables_total', to_char(v_credit_total, 'FM999999999990.00'),
      'top_balances', v_top_credit
    ),
    'inventory', jsonb_build_object(
      'delivery_litres', to_char(v_deliveries, 'FM999999999990.000')
    ),
    'cash_variances', v_variances
  );
end;
$$;

revoke all on function public.org_operations_report (uuid, date, date, uuid, text) from public;
grant execute on function public.org_operations_report (uuid, date, date, uuid, text) to authenticated;