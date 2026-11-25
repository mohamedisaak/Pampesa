# Production smoke test

Run after Supabase wipe, Vercel deploy, and Play internal build.

## Production URLs

- Station web: https://station-web-three.vercel.app
- Platform admin: https://platform-admin-six-zeta.vercel.app

Configure Supabase Auth redirect URLs per [SUPABASE_AUTH_URLS.md](./SUPABASE_AUTH_URLS.md).

## 1. Station web

1. Open production station-web URL.
2. Sign up with a fresh email (Auth users were wiped).
3. Create organisation and first station.

## 2. Platform admin

1. In Supabase SQL Editor, grant admin per [supabase/PLATFORM_ADMIN.md](../supabase/PLATFORM_ADMIN.md).
2. Sign in at production platform-admin URL.
3. Confirm organisation appears on the dashboard list.

## 3. Mobile (EAS build)

1. Install internal-track APK/AAB from Play Console.
2. Sign in as owner/manager — org loads.
3. Sign in as attendant — open shift, record sales, close and submit.
4. Manager: **Review** submitted shift, then **Approve**.

## 4. RLS

1. Second organisation signup with another email.
2. Confirm it cannot see the first organisation’s stations or shifts.

## Auth redirect URLs (Supabase dashboard)

Include production origins for:

- Station web: `https://<station-web-host>/**`
- Platform admin: `https://<platform-admin-host>/**`
- Mobile: `pampesa://**`

Set **Site URL** to the station-web production origin.