# Pampesa deployment

## Environments

| Environment | Purpose |
|-------------|---------|
| Local | `supabase start`, Next.js on 3000/3001, Expo dev server |
| Staging | Linked Supabase branch/project + Vercel preview |
| Production | Supabase production + Vercel production |

## Supabase (cloud)

1. Link: `supabase link --project-ref <ref>` (see [supabase/LINKING.md](./supabase/LINKING.md)).
2. Deploy schema: `supabase db push`.
3. **Wipe tenant data (production fresh start):** [supabase/scripts/reset-tenant-data.sql](./supabase/scripts/reset-tenant-data.sql).
4. Auth → URL configuration: set **Site URL** to production station-web origin; add redirect URLs for station-web, platform-admin, and `pampesa://`.
5. Edge Functions: `supabase functions deploy` (when implemented; M-Pesa Phase 9).
6. Never expose the service role key in client builds (Vercel/EAS public env).

## Next.js (Vercel)

Two projects from this monorepo:

| Vercel project | Root directory | Port (local) |
|----------------|----------------|--------------|
| Station dashboard | `apps/station-web` | 3000 |
| Platform admin | `apps/platform-admin` | 3001 |

Per project, set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Install command: `pnpm install` (set at repo root; override **Root Directory** per app).

Build command (default): `pnpm build` or `next build` if using app-level install.

Optional: `vercel.json` in each app is not required; set **Root Directory** in the Vercel dashboard.

After deploy, copy production URLs into:

- Supabase Auth redirect URLs
- Mobile EAS env: `EXPO_PUBLIC_STATION_WEB_URL` (HTTPS station-web URL)

## Mobile (EAS → Google Play)

Config: [`apps/mobile/eas.json`](./apps/mobile/eas.json), Android application id `com.pampesa.app`.

EAS **production** environment (dashboard, not git):

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_STATION_WEB_URL`

```bash
cd apps/mobile
pnpm exec eas-cli build --platform android --profile production
pnpm exec eas-cli submit --platform android --profile production
```

First release: use **Internal testing** on Play Console, then promote after smoke tests.

## GitHub

CI: [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on push/PR to `main`.

## Production smoke checklist

- [ ] station-web: sign up, create organisation and station
- [ ] platform-admin: grant `platform_profiles`, sign in, see org list
- [ ] Mobile: attendant shift open/close; manager shift review/approve
- [ ] Second org cannot read first org data (RLS)

## M-Pesa Daraja (Phase 9)

Callback URL points to Edge Function; secrets in Supabase function secrets only.