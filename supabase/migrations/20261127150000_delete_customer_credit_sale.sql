-- Remove a credit sale line from an open shift (manager / attendant correction).

create or replace function public.delete_customer_credit_sale (
  p_organisation_id uuid,
  p_shift_credit_sale_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scs public.shift_credit_sales;
  v_shift public.shifts;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.can_correct_credit_sale (p_organisation_id) then
    raise exception 'Not authorised';
  end if;

  select * into v_scs
  from public.shift_credit_sales
  where id = p_shift_credit_sale_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Credit sale not found';
  end if;

  v_shift := private.assert_shift_open (v_scs.shift_id);
  if v_shift.organisation_id <> p_organisation_id then
    raise exception 'Shift does not belong to organisation';
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  if v_scs.credit_sale_id is not null then
    delete from public.customer_ledger_entries
    where credit_sale_id = v_scs.credit_sale_id
      and organisation_id = p_organisation_id
      and entry_type = 'credit_sale';

    delete from public.credit_sales
    where id = v_scs.credit_sale_id
      and organisation_id = p_organisation_id;
  end if;

  delete from public.shift_credit_sales
  where id = v_scs.id;
end;
$$;

revoke all on function public.delete_customer_credit_sale (uuid, uuid) from public;
grant execute on function public.delete_customer_credit_sale (uuid, uuid) to authenticated;