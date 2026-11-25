# Database basics for Pampesa

Fuel stations need **accurate numbers**. Postgres stores amounts as `NUMERIC`, not floating point.

**Migrations** in `supabase/migrations/` change the schema in order—never edit old migrations after they ship.

Phase 0 only adds plumbing; Phase 1 adds organisations and security.