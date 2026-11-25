-- reconcile_shift (phase 6 / attendant mobile) sums shift_other_non_cash_sales,
-- but phase 4 created shift_other_payments. Align the table name.

alter table public.shift_other_payments rename to shift_other_non_cash_sales;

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

  insert into public.shift_other_non_cash_sales (organisation_id, station_id, shift_id, method, amount)
  values (v_shift.organisation_id, v_shift.station_id, v_shift.id, trim(p_method), p_amount)
  returning id into v_id;

  return v_id;
end;
$$;