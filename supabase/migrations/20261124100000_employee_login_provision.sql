-- Link an auth user to an employee and grant attendant org membership (service role only).

create or replace function public.attach_employee_auth_account (
  p_organisation_id uuid,
  p_employee_id uuid,
  p_user_id uuid,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee public.employees;
  v_member_id uuid;
  v_role_id uuid;
  v_email text;
begin
  v_email := lower(trim(p_email));
  if v_email = '' then
    raise exception 'Email is required';
  end if;

  select * into v_employee
  from public.employees
  where id = p_employee_id and organisation_id = p_organisation_id;

  if not found then
    raise exception 'Employee not found';
  end if;

  if exists (
    select 1 from public.employees
    where organisation_id = p_organisation_id
      and user_id = p_user_id
      and id <> p_employee_id
  ) then
    raise exception 'This login is already linked to another employee';
  end if;

  if v_employee.user_id is not null and v_employee.user_id is distinct from p_user_id then
    raise exception 'Employee already linked to a different login';
  end if;

  update public.employees
  set
    user_id = p_user_id,
    email = v_email,
    updated_at = now()
  where id = p_employee_id;

  select id into v_role_id
  from public.organisation_roles
  where organisation_id = p_organisation_id and code = 'attendant';

  if v_role_id is null then
    raise exception 'Attendant role missing — apply latest migration';
  end if;

  insert into public.organisation_members (organisation_id, user_id, status)
  values (p_organisation_id, p_user_id, 'active')
  on conflict (organisation_id, user_id) do update set status = 'active', updated_at = now()
  returning id into v_member_id;

  if v_member_id is null then
    select id into v_member_id
    from public.organisation_members
    where organisation_id = p_organisation_id and user_id = p_user_id;
  end if;

  insert into public.organisation_member_roles (organisation_member_id, organisation_role_id)
  values (v_member_id, v_role_id)
  on conflict do nothing;

  insert into public.audit_logs (organisation_id, actor_user_id, action, target_type, target_id, metadata)
  values (
    p_organisation_id,
    null,
    'employee.login_provisioned',
    'employee',
    p_employee_id::text,
    jsonb_build_object('user_id', p_user_id, 'email', v_email)
  );
end;
$$;

revoke all on function public.attach_employee_auth_account (uuid, uuid, uuid, text) from public;
grant execute on function public.attach_employee_auth_account (uuid, uuid, uuid, text) to service_role;