-- Customer credit payments (cash / M-Pesa) adjust shift reconciliation like old-debt till
-- movements, while still reducing the customer ledger.

alter table public.shift_till_movements
add column if not exists customer_payment_id uuid references public.customer_payments (id) on delete cascade;

create unique index if not exists shift_till_movements_customer_payment_idx
on public.shift_till_movements (customer_payment_id)
where customer_payment_id is not null;

create or replace function private.sync_customer_payment_till_movement (p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.customer_payments;
  v_customer public.customers;
  v_ledger public.customer_ledger_entries;
  v_kind public.till_movement_kind;
  v_note text;
begin
  select * into v_payment
  from public.customer_payments
  where id = p_payment_id;

  if not found then
    delete from public.shift_till_movements
    where customer_payment_id = p_payment_id;
    return;
  end if;

  select * into v_customer
  from public.customers
  where id = v_payment.customer_id;

  select * into v_ledger
  from public.customer_ledger_entries
  where customer_payment_id = v_payment.id
    and entry_type = 'payment';

  if not found or v_ledger.shift_id is null then
    delete from public.shift_till_movements
    where customer_payment_id = p_payment_id;
    return;
  end if;

  v_kind := case v_payment.payment_method
    when 'cash' then 'cash_debt_payment'::public.till_movement_kind
    when 'm_pesa' then 'debt_payment'::public.till_movement_kind
    else null
  end;

  if v_kind is null then
    delete from public.shift_till_movements
    where customer_payment_id = p_payment_id;
    return;
  end if;

  v_note := 'Customer payment: ' || v_customer.name;
  if v_payment.note is not null then
    v_note := v_note || ' — ' || v_payment.note;
  end if;

  if exists (
    select 1 from public.shifts sh
    where sh.id = v_ledger.shift_id
      and sh.status in ('open', 'reopened')
  ) then
    perform private.clear_shift_reconciliation (v_ledger.shift_id);
  end if;

  delete from public.shift_till_movements
  where customer_payment_id = p_payment_id;

  insert into public.shift_till_movements (
    organisation_id,
    station_id,
    shift_id,
    kind,
    direction,
    amount,
    note,
    customer_payment_id
  )
  select
    sh.organisation_id,
    sh.station_id,
    sh.id,
    v_kind,
    'in',
    v_payment.amount,
    v_note,
    v_payment.id
  from public.shifts sh
  where sh.id = v_ledger.shift_id;
end;
$$;

revoke all on function private.sync_customer_payment_till_movement (uuid) from public;
grant execute on function private.sync_customer_payment_till_movement (uuid) to authenticated, service_role;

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
  v_link_shift_id uuid;
  v_employee_id uuid;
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

  v_link_shift_id := p_shift_id;

  if v_link_shift_id is null then
    v_employee_id := private.linked_employee_id (p_organisation_id);
    if v_employee_id is not null then
      select * into v_shift
      from public.shifts
      where organisation_id = p_organisation_id
        and employee_id = v_employee_id
        and status in ('open', 'reopened')
      order by start_time desc
      limit 1;

      if found then
        v_link_shift_id := v_shift.id;
      end if;
    end if;
  end if;

  if v_link_shift_id is not null then
    v_shift := private.assert_shift_open (v_link_shift_id);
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
    v_link_shift_id,
    (select s.employee_id from public.shifts s where s.id = v_link_shift_id)
  );

  perform private.sync_customer_payment_till_movement (v_payment_id);

  return v_payment_id;
end;
$$;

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

  perform private.sync_customer_payment_till_movement (v_payment.id);

  return v_payment.id;
end;
$$;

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
    perform private.clear_shift_reconciliation (v_ledger.shift_id);
  end if;

  delete from public.shift_till_movements
  where customer_payment_id = v_payment.id;

  delete from public.customer_ledger_entries
  where id = v_ledger.id;

  delete from public.customer_payments
  where id = v_payment.id;
end;
$$;

-- Backfill till rows for shift-linked cash / M-Pesa customer payments.
do $$
declare
  v_id uuid;
begin
  for v_id in
    select cp.id
    from public.customer_payments cp
    join public.customer_ledger_entries e
      on e.customer_payment_id = cp.id and e.entry_type = 'payment'
    where e.shift_id is not null
      and cp.payment_method in ('cash', 'm_pesa')
  loop
    perform private.sync_customer_payment_till_movement (v_id);
  end loop;
end;
$$;