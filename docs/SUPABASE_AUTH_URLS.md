# Supabase Auth URL configuration

Project ref: `cpwtfojahrokjuqfqdlt` (dashboard → Authentication → URL configuration).

## Site URL

Set to your **production station-web** origin (HTTPS): `https://station-web-three.vercel.app`.

## Redirect URLs (add each production origin)

```
https://station-web-three.vercel.app/**
https://platform-admin-six-zeta.vercel.app/**
pampesa://**
http://localhost:3000/**
http://localhost:3001/**
http://127.0.0.1:3000/**
http://127.0.0.1:3001/**
```

Keep localhost entries during development.

## Email links open `localhost:3000` (production site is live)

Supabase uses **Site URL** as the default redirect when a link is invalid, expired, or not allowed. Fix both sides:

1. **Supabase dashboard** → [Authentication → URL configuration](https://supabase.com/dashboard/project/cpwtfojahrokjuqfqdlt/auth/url-configuration):
   - **Site URL** = `https://station-web-three.vercel.app` (not `http://localhost:3000`).
   - **Redirect URLs** must include `https://station-web-three.vercel.app/**` (see list above).
2. **Vercel** (station-web project): set `NEXT_PUBLIC_STATION_WEB_URL=https://station-web-three.vercel.app`, redeploy.
3. **Request a new confirmation email** (old links show `otp_expired`). Use **Sign up again** or resend from Supabase Auth → Users after the dashboard is fixed.

## After wipe

All Auth users were removed. Owners must **sign up again** on station-web; platform admins need a new `platform_profiles` row per [supabase/PLATFORM_ADMIN.md](../supabase/PLATFORM_ADMIN.md).