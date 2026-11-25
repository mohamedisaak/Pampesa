# Pampesa testing

## Commands

```bash
pnpm test          # turbo → package tests
pnpm typecheck
pnpm lint
pnpm build
```

## Package tests

- **Vitest** in `@pampesa/reconciliation` and `@pampesa/validation`
- Golden scenarios with **explicit expected values** (not mirrored duplicate implementations)

## Database / RLS

Integration test: `packages/supabase/src/rls.integration.test.ts`

```bash
export SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
export SUPABASE_ANON_KEY="your-publishable-or-anon-key"
export SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
pnpm --filter @pampesa/supabase test:rls
```

Skipped when `SUPABASE_SERVICE_ROLE_KEY` is unset. Additional SQL fixtures may be added under `supabase/tests/`.

## CI

GitHub Actions workflow `.github/workflows/ci.yml` runs install, typecheck, lint, test, and build when a remote exists.

Local equivalent: run the same commands from the repo root.

## Mobile / E2E

Deferred to Phase 10; attendant flows will use device or simulator checks plus offline sync tests.