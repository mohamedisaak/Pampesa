# Grant a platform administrator

Platform staff are stored in `platform_profiles` with a `platform_role_id`. Customer users must not self-assign this row (no INSERT policy for authenticated).

After a user registers in Supabase Auth, run **once** in the SQL editor (as postgres / service role) or via CLI:

```sql
insert into public.platform_profiles (user_id, platform_role_id)
select
  u.id,
  r.id
from auth.users u
cross join public.platform_roles r
where u.email = 'your-staff@example.com'
  and r.code = 'platform_administrator';
```

They can then sign in at `apps/platform-admin` and open `/dashboard`.