# Row Level Security (RLS)

RLS is Postgres feature: policies filter which rows a database role can read or write.

In Supabase, logged-in users use the `authenticated` role. Policies check `auth.uid()` against membership tables.

Never rely on the React app alone to hide data.