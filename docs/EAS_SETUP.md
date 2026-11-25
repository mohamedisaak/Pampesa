# EAS and Google Play

## One-time

1. [Expo account](https://expo.dev/signup) and `pnpm exec eas-cli login`
2. In `apps/mobile`: `pnpm exec eas-cli init` (links project; may update `app.json` `extra.eas.projectId`)
3. Google Play Developer account
4. Play Console → create app **Pampesa**, package `co.ke.pampesa.app`

## Environment (EAS dashboard → Environment variables → production)

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_STATION_WEB_URL` (HTTPS station-web, required for manager WebView)

## Build and submit

**First Android build:** run in your own terminal so EAS can create the Android keystore when prompted:

```bash
cd apps/mobile
pnpm exec eas build --platform android --profile production
```

Then:

```bash
pnpm exec eas submit --platform android --profile production --latest
```

EAS project: https://expo.dev/accounts/mohamedisaak/projects/pampesa

`eas.json` uses **internal** testing track and **draft** release status for the first upload.

Configure a Google Play service account JSON in EAS for automated submit, or upload the AAB manually from the build artifact page.