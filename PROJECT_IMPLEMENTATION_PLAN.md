# Pampesa — project implementation plan

## Current phase

**Phase 8 — Reports and dashboards** (complete — ready for Phase 9)

## Architecture summary

pnpm + Turborepo monorepo; three client apps; shared packages; Supabase (Auth, Postgres, RLS, Edge Functions); Vercel for Next.js (later).

See [ARCHITECTURE.md](./ARCHITECTURE.md).

## Phase plan

| Phase | Name | Status |
|-------|------|--------|
| 0 | Architecture and foundation | **Complete** |
| 1 | Authentication and multi-tenancy | **Complete** |
| 2 | Station setup | **Complete** |
| 3 | Shift and machine assignments | **Complete** |
| 4 | Reconciliation engine | **Complete** |
| 5 | Credit management | **Complete** |
| 6 | Inventory and deliveries | **Complete** |
| 7 | Expenses and suppliers | **Complete** |
| 8 | Reports and dashboards | **Complete** |
| 9 | SaaS administration and billing | **Next** |
| 10 | Offline support and production hardening | Pending |

## Completed phases

### Phase 0 (foundation)

- Monorepo (pnpm 9, Turborepo, TypeScript, ESLint, Prettier)
- Apps: mobile (Expo + NativeWind), station-web, platform-admin (Next.js + shadcn-style UI)
- Packages including reconciliation smoke tests (M-Pesa §48, §49)
- Supabase config, migration `20251118120000_phase0_plumbing.sql`, linking docs
- Documentation and teaching stubs; GitHub Actions CI template
- Verified: `pnpm test`, `typecheck`, `lint`, `build` pass

### Phase 1 (auth & multi-tenancy)

- Migration `20261118190508_phase1_auth_multitenancy.sql` (profiles, platform/org RBAC, stations shell, RLS, RPCs)
- `@pampesa/supabase` package, station-web & platform-admin auth + dashboards, mobile sign-in
- Invitations via `create_organisation_invitation` / `accept_organisation_invitation`
- RLS integration test in `@pampesa/supabase` (runs when `SUPABASE_SERVICE_ROLE_KEY` is set)

### Phase 2 (station setup)

- Migration `20261120120000_phase2_station_setup.sql` (fuel catalog, employees, tanks, machines, nozzles, prices, RPCs, RLS)
- Station-web: create station, configure prices/tanks/machines/nozzles/employees per station
- Validation schemas and `@pampesa/business-rules` nozzle count test

### Phase 3 (shifts & assignments)

- Migration `20261121120000_phase3_shifts.sql` (shifts, machine/nozzle assignments, readings, overlap rules, RPCs)
- Station-web: open shifts, assign machines/nozzles, handover readings per station

### Phase 4 (reconciliation)

- `@pampesa/reconciliation` calculates litres, price segments, M-Pesa from the till ledger, cash variance, tank stock, handovers, and shift lifecycle rules
- Golden tests cover the 40 reconciliation scenarios, including the combined two-attendant case
- Migration `20261121170000_phase4_reconciliation.sql` stores till movements, credit, meter segments, and the official result
- `reconcile_shift` computes totals in Postgres. The web app records inputs and displays that result
- Submit, approve, and lock. Lock posts nozzle litres to tank stock once. Reopen reverses that posting

### Phase 5 (credit management)

- Migration `20261121190000_phase5_credit_management.sql` (customers, ledger, credit sales, payments, balances view)
- Register and approve customers with credit limits; statements from the ledger
- `record_customer_credit_sale` ties credit to shift, attendant, customer, and shift reconciliation (no double stock deduction)
- `record_customer_payment` reduces receivables; old debt on the till stays separate (Phase 4 till movements)
- Station-web: **Credit customers** on the org dashboard; credit on shift close uses approved customers only

### Phase 6 (inventory & deliveries)

- Migration `20261121200000_phase6_inventory_deliveries.sql` (`tank_movements`, `shift_tank_dips`, delivery/transfer/adjustment RPCs)
- Deliveries and adjustments update `current_stock_litres` immediately via a guarded ledger
- `reconcile_shift` returns `tank_checks` when dip readings exist (expected stock vs physical dip)
- Station-web: **Inventory & deliveries** per station; optional tank dips on shift close

### Phase 7 (expenses & suppliers)

- Migration `20261121210000_phase7_expenses_suppliers.sql` (suppliers, categories, expenses, approve/pay workflow)
- Fuel deliveries can reference an approved **fuel supplier** on `tank_movements`
- Station-web: **Expenses & suppliers** on the org dashboard; delivery supplier picker on inventory

### Phase 8 (reports & dashboards)

- Migration `20261121220000_phase8_reports.sql` — `org_operations_report` RPC (sales, outcomes, expenses, credit, deliveries)
- Station-web: **Reports** page with date/station filters, KPI cards, CSV export (`reports.export`)
- Org home: **Last 7 days** summary from the same RPC

## Database migration status

| Migration | Purpose |
|-----------|---------|
| `20251118120000_phase0_plumbing.sql` | `pgcrypto`, `private` schema, `set_updated_at()` |
| `20261118190508_phase1_auth_multitenancy.sql` | Auth, organisations, RLS, invitations |
| `20261120120000_phase2_station_setup.sql` | Station assets, employees, fuel prices, setup RPCs |
| `20261121120000_phase3_shifts.sql` | Shifts, machine/nozzle assignments, handover readings |
| `20261121143000_tank_opening_stock.sql` | Tank opening dip reading and current stock litres |
| `20261121170000_phase4_reconciliation.sql` | Till ledger, official shift reconciliation, lock posts tank stock |
| `20261121180000_cash_debt_payment_kind.sql` | Till movement kind for old debt paid by cash |
| `20261121181000_cash_debt_payment.sql` | Cash debt in expected-cash calculation |
| `20261121190000_phase5_credit_management.sql` | Customers, credit sales, payments, receivables ledger |
| `20261121200000_phase6_inventory_deliveries.sql` | Tank movements, shift dips, inventory RPCs, tank variance in reconcile |
| `20261121210000_phase7_expenses_suppliers.sql` | Suppliers, expense categories, expense approval and payment status |
| `20261121220000_phase8_reports.sql` | `org_operations_report` for dashboards and CSV export |
| `20261123120000_attendant_roles_mobile.sql` | Attendant/supervisor roles, employee mobile invites, workspace RPC, shift self-service guards |
| `20261124100000_employee_login_provision.sql` | `attach_employee_auth_account` (service role) for manager-provisioned attendant logins |

## Testing status

| Area | Status |
|------|--------|
| `@pampesa/reconciliation` M-Pesa smoke tests (§48, §49) | Implemented |
| `@pampesa/validation` money schema | Implemented |
| RLS / tenant isolation | Implemented (integration test; set service role env to run) |
| Reconciliation golden suite (40 scenarios) | Implemented in `@pampesa/reconciliation` |

## Known issues

- Supabase CLI may not be installed on all dev machines — see `supabase/LINKING.md`.
- Cloud link is manual until project ref is provided.
- NativeWind + workspace monorepo may require Metro cache reset after dependency changes.

## Decisions

| Decision | Rationale |
|----------|-----------|
| pnpm + Turborepo | Monorepo scale and CI caching |
| decimal.js in reconciliation package | Spec: no float financial math |
| `private` schema for security definer helpers | Supabase RLS best practice |
| Local git only (no remote) | User preference until GitHub push requested |
| Workspace packages export TypeScript source | Faster Next/Expo dev without pre-build |

## Risks

| Risk | Mitigation |
|------|------------|
| Financial calculation errors | Single reconciliation package + golden tests |
| Tenant data leaks | RLS from Phase 1; automated two-org tests |
| Scope creep | Phase gates in this document |