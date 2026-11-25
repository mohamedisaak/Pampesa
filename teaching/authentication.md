# Authentication (Phase 1)

Users sign in with **Supabase Auth** (email + password in the web and mobile apps; phone OTP can be added later).

After login:

1. A row in `profiles` is created automatically for new users.
2. Station owners create an organisation via `create_organisation` (you become **owner**).
3. **RLS** in Postgres ensures you only see organisations you belong to.
4. Invitations use a token link (`/invite/<token>`) and `accept_organisation_invitation`.

Platform staff are separate: see `supabase/PLATFORM_ADMIN.md`.

### Pump attendants (mobile)

1. Manager adds an employee and assigns them to a station.
2. On station setup, **Create mobile login** sets the attendant&apos;s email and password (requires `SUPABASE_SERVICE_ROLE_KEY` on station-web).
3. Share those credentials with the attendant; they sign in on the **Pampesa mobile app** (no invite link required).
4. `employees.user_id` is set; the mobile app loads `get_attendant_workspace` for shift operations.

Optional: **Send mobile invite** still works for self-service sign-up via `/invite/<token>`.

Attendant accounts have `shifts.start` but not `shifts.approve`. Station-web shift entry is read-only for supervisors and owners; attendants use the Expo app.