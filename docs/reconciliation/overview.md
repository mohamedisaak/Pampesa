# Reconciliation

Official shift totals are calculated by `reconcile_shift` in Postgres and specified by `@pampesa/reconciliation`.

See [RECONCILIATION_SPEC.md](../../RECONCILIATION_SPEC.md).

Apply `supabase/migrations/20261121170000_phase4_reconciliation.sql` before using Close and reconcile on the shifts page.
