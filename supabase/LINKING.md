# Linking a new Supabase cloud project

1. Install the [Supabase CLI](https://supabase.com/docs/guides/cli).
2. Create a new project in the [Supabase dashboard](https://supabase.com/dashboard).
3. From the repository root:

```bash
supabase login
supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase db push --remote
```

4. Copy project URL and anon key into:

- `apps/station-web/.env.local`
- `apps/platform-admin/.env.local`
- `apps/mobile/.env`

Use `.env.example` files as templates. Do not commit secrets.

**Phase 0 note:** Migrations are versioned in `supabase/migrations/`. Cloud link is required before production deploy; local `supabase start` works without cloud for development.

## Production data reset

To empty tenant data and auth users on the **linked cloud project** (schema unchanged):

1. Back up in the Supabase dashboard if you may need old data.
2. Push latest schema: `supabase db push`.
3. Run [`scripts/reset-tenant-data.sql`](./scripts/reset-tenant-data.sql) in the SQL Editor, or:
   ```bash
   supabase db query --remote --yes -f supabase/scripts/reset-tenant-data.sql
   ```
4. Re-create platform admins per [PLATFORM_ADMIN.md](./PLATFORM_ADMIN.md).