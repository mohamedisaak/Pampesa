# Pampesa architecture

## System context

Pampesa serves **customer organisations** that operate one or more **stations**. Platform staff use a separate admin app. Pump staff use a single React Native app with role-based UI.

```
Pampesa Platform
└── Customer Organisation
      ├── Station A (tanks, machines, nozzles, shifts, …)
      └── Station B
```

## Client applications

| App | Stack | Purpose |
|-----|-------|---------|
| `apps/station-web` | Next.js 15, Tailwind, shadcn-style components | Organisation and station administration |
| `apps/platform-admin` | Next.js 15 | Subscriptions, org lifecycle, platform ops |
| `apps/mobile` | Expo, Expo Router, NativeWind | Attendant, supervisor, owner mobile flows |

## Shared packages

| Package | Role |
|---------|------|
| `@pampesa/shared-types` | Branded IDs, constants |
| `@pampesa/validation` | Zod schemas |
| `@pampesa/business-rules` | Domain invariants (e.g. nozzle counts) |
| `@pampesa/reconciliation` | **Authoritative** financial reconciliation math |
| `@pampesa/ui` | Shared UI (expanded later) |
| `@pampesa/utilities` | Small shared helpers |

Reconciliation logic must not be duplicated in mobile or web clients.

## Backend

**Supabase** provides:

- Authentication (phone, email, OTP)
- PostgreSQL with RLS for tenant isolation
- Edge Functions for privileged workflows
- Realtime, Storage as needed

No separate application server unless a documented exception arises.

## Data flow (reconciliation)

1. Clients capture shift inputs (readings, till movements, credit sales).
2. Edge Function or RPC loads data inside a transaction.
3. `@pampesa/reconciliation` computes official totals.
4. Results persist to `shift_reconciliations` (Phase 4+).
5. Clients display server-computed values only.

## Deployment (target)

- Next.js → Vercel
- Supabase → managed project (staging / production)
- Mobile → EAS Build (Phase 10+)
- CI → GitHub Actions when remote is configured