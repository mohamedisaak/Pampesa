# Pampesa

**Pampesa** is a multi-tenant SaaS platform for managing petrol stations in Kenya—fuel sales, inventory, shifts, M-Pesa tills, credit, reconciliation, and subscription billing.

## Applications

| App | Path | Dev command |
|-----|------|-------------|
| Station management (web) | `apps/station-web` | `pnpm --filter @pampesa/station-web dev` |
| Platform administration | `apps/platform-admin` | `pnpm --filter @pampesa/platform-admin dev` |
| Mobile (iOS / Android) | `apps/mobile` | `pnpm --filter @pampesa/mobile dev` — attendants (native); managers embed station-web |

## Prerequisites

- Node.js 20+ (see `.nvmrc`)
- [pnpm](https://pnpm.io/) 9+
- [Supabase CLI](https://supabase.com/docs/guides/cli) (optional for local Postgres)

## Quick start

```bash
pnpm install
pnpm build
pnpm test
pnpm dev
```

Copy `.env.example` files into each app (see `supabase/LINKING.md`).

## Deployment

- [DEPLOYMENT.md](./DEPLOYMENT.md) — Supabase, Vercel, EAS / Play Store
- [docs/GITHUB_SETUP.md](./docs/GITHUB_SETUP.md) — GitHub remote
- [docs/PRODUCTION_SMOKE.md](./docs/PRODUCTION_SMOKE.md) — post-deploy checklist

## Documentation

- [PROJECT_IMPLEMENTATION_PLAN.md](./PROJECT_IMPLEMENTATION_PLAN.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [SECURITY.md](./SECURITY.md)
- [DATABASE.md](./DATABASE.md)
- [RECONCILIATION_SPEC.md](./RECONCILIATION_SPEC.md)
- [TESTING.md](./TESTING.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)

## Phase

**Current phase:** 0 (foundation). **Next:** Phase 1 — authentication and multi-tenancy.