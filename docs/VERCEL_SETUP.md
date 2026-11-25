# Vercel setup

Create **two** projects from the same GitHub repo.

| Setting | Station web | Platform admin |
|---------|-------------|----------------|
| Root Directory | `apps/station-web` | `apps/platform-admin` |
| Framework | Next.js | Next.js |
| Node.js | 20.x (matches `.nvmrc`) |

Environment variables (Production + Preview):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

`vercel.json` in each app runs monorepo `pnpm install` from the repository root.

## CLI (optional)

```bash
pnpm add -g vercel   # or npx vercel
cd apps/station-web && vercel --prod
cd apps/platform-admin && vercel --prod
```

Link each directory to its own Vercel project when prompted.

After deploy, set Supabase Auth redirect URLs and mobile `EXPO_PUBLIC_STATION_WEB_URL` to the **station-web** HTTPS URL.