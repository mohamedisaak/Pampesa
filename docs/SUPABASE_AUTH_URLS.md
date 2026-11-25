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

## After wipe

All Auth users were removed. Owners must **sign up again** on station-web; platform admins need a new `platform_profiles` row per [supabase/PLATFORM_ADMIN.md](../supabase/PLATFORM_ADMIN.md).