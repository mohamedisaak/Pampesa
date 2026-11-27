-- Station managers (shift approve/close) may correct credit sales on open shifts.

create or replace function private.can_correct_credit_sale (p_organisation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.has_org_permission (p_organisation_id, 'credit.create')
    or private.has_org_permission (p_organisation_id, 'shifts.approve')
    or private.has_org_permission (p_organisation_id, 'shifts.close');
$$;

revoke all on function private.can_correct_credit_sale (uuid) from public;
grant execute on function private.can_correct_credit_sale (uuid) to authenticated, service_role;

create or replace function public.update_customer_credit_sale (
  p_organisation_id uuid,
  p_shift_credit_sale_id uuid,
  p_customer_id uuid,
  p_fuel_product_id uuid,
  p_litres numeric default null,
  p_unit_price numeric default null,
  p_sale_amount numeric default null,
  p_vehicle_registration text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scs public.shift_credit_sales;
  v_shift public.shifts;
  v_customer public.customers;
  v_credit_sale public.credit_sales;
  v_price numeric;
  v_litres numeric;
  v_amount numeric;
  v_outstanding numeric;
  v_old_customer_id uuid;
  v_old_amount numeric;
  v_vehicle_reg text;
begin
  if auth.uid () is null then
    raise exception 'Not authenticated';
  end if;
  if not private.can_correct_credit_sale (p_organisation_id) then
    raise exception 'Not authorised';
  end if;

  if (p_sale_amount is null or p_sale_amount <= 0) and (p_litres is null or p_litres <= 0) then
    raise exception 'Enter litres or a sale amount';
  end if;
  if p_sale_amount is not null and p_sale_amount > 0 and p_litres is not null and p_litres > 0 then
    raise exception 'Enter either litres or sale amount, not both';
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

  if v_scs.credit_sale_id is null then
    raise exception 'This credit entry cannot be edited (missing sale link)';
  end if;

  select * into v_credit_sale
  from public.credit_sales
  where id = v_scs.credit_sale_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Credit sale record not found';
  end if;

  v_old_customer_id := v_scs.customer_id;
  v_old_amount := v_scs.amount;

  select * into v_customer
  from public.customers
  where id = p_customer_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Customer not found';
  end if;
  if v_customer.credit_status <> 'approved' then
    raise exception 'Customer is not approved for credit';
  end if;

  v_vehicle_reg := private.assert_customer_vehicle (p_customer_id, p_vehicle_registration);
  if v_vehicle_reg is null then
    v_vehicle_reg := coalesce(
      private.normalize_vehicle_registration (v_credit_sale.vehicle_registration),
      private.normalize_vehicle_registration (v_customer.vehicle_registration)
    );
  end if;

  if p_unit_price is not null then
    v_price := p_unit_price;
  else
    select sfp.current_selling_price into v_price
    from public.station_fuel_products sfp
    where sfp.station_id = v_shift.station_id
      and sfp.fuel_product_id = p_fuel_product_id
      and sfp.active;
    if v_price is null then
      raise exception 'Set a selling price for this fuel at the station';
    end if;
  end if;

  if p_sale_amount is not null and p_sale_amount > 0 then
    v_amount := round(p_sale_amount, 2);
    v_litres := round(v_amount / v_price, 3);
    if v_litres <= 0 then
      raise exception 'Sale amount is too low for the current fuel price';
    end if;
  else
    v_litres := p_litres;
    v_amount := round(v_litres * v_price, 2);
  end if;

  v_outstanding := private.customer_outstanding (p_customer_id);
  if p_customer_id = v_old_customer_id then
    if v_customer.credit_limit > 0 and v_outstanding - v_old_amount + v_amount > v_customer.credit_limit then
      raise exception 'Credit limit exceeded (balance %, limit %)', v_outstanding - v_old_amount + v_amount, v_customer.credit_limit;
    end if;
  else
    if v_customer.credit_limit > 0 and v_outstanding + v_amount > v_customer.credit_limit then
      raise exception 'Credit limit exceeded (balance %, limit %)', v_outstanding + v_amount, v_customer.credit_limit;
    end if;
  end if;

  perform private.clear_shift_reconciliation (v_shift.id);

  update public.credit_sales
  set
    customer_id = p_customer_id,
    fuel_product_id = p_fuel_product_id,
    litres = v_litres,
    unit_price = v_price,
    amount = v_amount,
    vehicle_registration = v_vehicle_reg
  where id = v_credit_sale.id;

  update public.shift_credit_sales
  set
    amount = v_amount,
    litres = v_litres,
    customer_id = p_customer_id,
    customer_label = v_customer.name
  where id = v_scs.id;

  update public.customer_ledger_entries
  set
    customer_id = p_customer_id,
    amount = v_amount
  where credit_sale_id = v_credit_sale.id and entry_type = 'credit_sale';

  return v_credit_sale.id;
end;
$$;