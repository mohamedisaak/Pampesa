-- Link attendant customer payments to shifts; managers may correct on open shifts.

drop function if exists public.record_customer_payment (
  uuid, uuid, numeric, public.customer_payment_method, text
);

create or replace function public.record_customer_payment (
  p_organisation_id uuid,
  p_customer_id uuid,
  p_amount numeric,
  p_payment_method public.customer_payment_method default 'cash',
  p_note text default null,
  p_shift_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_id uuid;
  v_shift public.shifts;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.has_org_permission (p_organisation_id, 'credit.record_payment') then
    raise exception 'Not authorised';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  if not exists (
    select 1 from public.customers
    where id = p_customer_id and organisation_id = p_organisation_id
  ) then
    raise exception 'Customer not found';
  end if;

  if p_shift_id is not null then
    v_shift := private.assert_shift_open (p_shift_id);
    if v_shift.organisation_id <> p_organisation_id then
      raise exception 'Shift does not belong to organisation';
    end if;
  end if;

  insert into public.customer_payments (
    organisation_id, customer_id, amount, payment_method, note, recorded_by
  )
  values (
    p_organisation_id, p_customer_id, p_amount, p_payment_method,
    nullif(trim(p_note), ''), auth.uid ()
  )
  returning id into v_payment_id;

  insert into public.customer_ledger_entries (
    organisation_id, customer_id, entry_type, amount, customer_payment_id, shift_id, employee_id
  )
  values (
    p_organisation_id, p_customer_id, 'payment', p_amount, v_payment_id,
    p_shift_id,
    (select s.employee_id from public.shifts s where s.id = p_shift_id)
  );

  return v_payment_id;
end;
$$;

revoke all on function public.record_customer_payment (
  uuid, uuid, numeric, public.customer_payment_method, text, uuid
) from public;
grant execute on function public.record_customer_payment (
  uuid, uuid, numeric, public.customer_payment_method, text, uuid
) to authenticated;

create or replace function public.update_customer_payment (
  p_organisation_id uuid,
  p_customer_payment_id uuid,
  p_amount numeric,
  p_payment_method public.customer_payment_method,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.customer_payments;
  v_ledger public.customer_ledger_entries;
  v_shift public.shifts;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.can_correct_credit_sale (p_organisation_id) then
    raise exception 'Not authorised';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  select * into v_payment
  from public.customer_payments
  where id = p_customer_payment_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Payment not found';
  end if;

  select * into v_ledger
  from public.customer_ledger_entries
  where customer_payment_id = v_payment.id
    and organisation_id = p_organisation_id
    and entry_type = 'payment';

  if not found then
    raise exception 'Ledger entry not found';
  end if;

  if v_ledger.shift_id is not null then
    v_shift := private.assert_shift_open (v_ledger.shift_id);
    if v_shift.organisation_id <> p_organisation_id then
      raise exception 'Shift does not belong to organisation';
    end if;
  end if;

  update public.customer_payments
  set
    amount = p_amount,
    payment_method = p_payment_method,
    note = nullif(trim(p_note), '')
  where id = v_payment.id;

  update public.customer_ledger_entries
  set amount = p_amount
  where id = v_ledger.id;

  return v_payment.id;
end;
$$;

revoke all on function public.update_customer_payment (
  uuid, uuid, numeric, public.customer_payment_method, text
) from public;
grant execute on function public.update_customer_payment (
  uuid, uuid, numeric, public.customer_payment_method, text
) to authenticated;

create or replace function public.delete_customer_payment (
  p_organisation_id uuid,
  p_customer_payment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.customer_payments;
  v_ledger public.customer_ledger_entries;
  v_shift public.shifts;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.can_correct_credit_sale (p_organisation_id) then
    raise exception 'Not authorised';
  end if;

  select * into v_payment
  from public.customer_payments
  where id = p_customer_payment_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Payment not found';
  end if;

  select * into v_ledger
  from public.customer_ledger_entries
  where customer_payment_id = v_payment.id
    and organisation_id = p_organisation_id
    and entry_type = 'payment';

  if not found then
    raise exception 'Ledger entry not found';
  end if;

  if v_ledger.shift_id is not null then
    v_shift := private.assert_shift_open (v_ledger.shift_id);
    if v_shift.organisation_id <> p_organisation_id then
      raise exception 'Shift does not belong to organisation';
    end if;
  end if;

  delete from public.customer_ledger_entries
  where id = v_ledger.id;

  delete from public.customer_payments
  where id = v_payment.id;
end;
$$;

revoke all on function public.delete_customer_payment (uuid, uuid) from public;
grant execute on function public.delete_customer_payment (uuid, uuid) to authenticated;