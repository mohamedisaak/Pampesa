# Pampesa security

## Principles

1. **RLS on all public business tables** (Phase 1+), default deny.
2. **Never trust client-supplied** `organisation_id`, `station_id`, roles, or financial totals.
3. **No service role key** in mobile or browser bundles.
4. **Authoritative financial numbers** computed server-side.

## Multi-tenancy

- Organisation-owned rows include `organisation_id`.
- Station-scoped rows include `station_id` where applicable.
- Membership validated via join tables and JWT `sub`, not `user_metadata`.

## Authorization

- Platform roles (super admin, billing, support) stored in platform tables.
- Organisation and station roles with granular permissions (`shifts.approve`, etc.).
- Users cannot self-assign platform or org admin roles.

## Platform admin access

Platform administrators **do not** receive blanket SELECT on customer shift or till data.

Support access (Phase 9) will use:

- Time-bound, audited **support sessions**
- Explicit customer consent or policy
- Logged actions in `platform_audit_logs`

## Supabase-specific

- Use `security_invoker` views where applicable.
- Keep `security definer` functions in `private` schema, not exposed via API.
- Storage policies: INSERT+SELECT+UPDATE for upsert paths.
- JWT refresh awareness for permission changes.

## Secrets

- `.env*` excluded from git; use `.env.example` templates.
- M-Pesa Daraja credentials only in Edge Functions / server env.

See [docs/security/overview.md](./docs/security/overview.md).