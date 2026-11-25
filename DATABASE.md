# Pampesa database

## Platform

PostgreSQL on Supabase, schema managed by migrations in `supabase/migrations/`.

## Phase 0

- Extension: `pgcrypto`
- Schema: `private` (non–API-exposed helpers)
- Function: `public.set_updated_at()` for future tables

## Types and precision (target)

| Quantity | PostgreSQL type |
|----------|-----------------|
| Currency | `NUMERIC(18,2)` |
| Fuel price | `NUMERIC(18,4)` |
| Litres | `NUMERIC(18,3)` |
| Meter readings | `NUMERIC(18,3)` |

## Entity groups (Phase 1+)

Documented in the master product spec:

- Platform, organisations, stations, employees
- Fuel products, tanks, machines, nozzles
- Shifts, sales, credit, tills, expenses, suppliers, deliveries
- SaaS billing (`subscription_plans`, `payment_provider_events`, …)
- Audit and ledgers

Full ER documentation will expand under `docs/database/` as migrations land.

## Local development

```bash
supabase start
supabase db reset   # applies migrations + seed.sql
```

## Cloud

See [supabase/LINKING.md](./supabase/LINKING.md).