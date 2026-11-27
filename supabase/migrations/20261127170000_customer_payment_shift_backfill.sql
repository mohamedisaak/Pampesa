-- Attendant customer payments were stored without shift_id before mobile passed p_shift_id.
-- Auto-link on record and backfill existing ledger rows onto the attendant's shift.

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

  return v_payment_id;
end;
$$;

revoke all on function public.record_customer_payment (
  uuid, uuid, numeric, public.customer_payment_method, text, uuid
) from public;
grant execute on function public.record_customer_payment (
  uuid, uuid, numeric, public.customer_payment_method, text, uuid
) to authenticated;

-- Backfill: link payment ledger rows to the attendant shift active when recorded.
with candidates as (
  select distinct on (e.id)
    e.id as ledger_id,
    s.id as shift_id,
    s.employee_id
  from public.customer_ledger_entries e
  join public.customer_payments cp on cp.id = e.customer_payment_id
  join public.employees emp on emp.user_id = cp.recorded_by
    and emp.organisation_id = e.organisation_id
  join public.shifts s on s.employee_id = emp.id
    and s.organisation_id = e.organisation_id
  where e.entry_type = 'payment'
    and e.shift_id is null
    and cp.recorded_by is not null
    and cp.created_at >= s.start_time
    and (s.end_time is null or cp.created_at <= s.end_time)
  order by e.id, s.start_time desc
)
update public.customer_ledger_entries e
set
  shift_id = c.shift_id,
  employee_id = c.employee_id
from candidates c
where e.id = c.ledger_id;