# EAS and Google Play

## One-time

1. [Expo account](https://expo.dev/signup) and `pnpm exec eas-cli login`
2. In `apps/mobile`: `pnpm exec eas-cli init` (links project; may update `app.json` `extra.eas.projectId`)
3. Google Play Developer account
4. Play Console → create app **Pampesa**, application id `com.pampesa.app` (user-facing name is **Pampesa** in `app.json`)

## Environment (EAS dashboard → Environment variables → production)

Set these on the **production** environment (preview/development profiles in `eas.json` use `environment: "production"` so APK test builds get the same values):

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_STATION_WEB_URL` (HTTPS station-web, required for manager WebView)

If an installed APK shows **Missing EXPO_PUBLIC_SUPABASE_***, the build did not receive these variables — fix env in the dashboard, then run a **new** `preview` or `production` build (reinstall the new APK/AAB).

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

**Long wait then quick failure?** EAS queue time can be 30–40 minutes on free tier; the actual build may only take ~1 minute.

- **`Unable to resolve @pampesa/validation`:** workspace packages must expose Metro-friendly `src` entry points (see `packages/validation/package.json`); `eas-build-post-install` builds upstream packages on the builder.
- **`createBundleReleaseJsAndAssets` / `node` exit 7:** Gradle invokes `node …/ @expo/cli export:embed` (not `pnpm expo`), so Babel must resolve from `apps/mobile/package.json`. Declare **`babel-preset-expo`**, **`@babel/core`**, and **`@babel/plugin-transform-react-jsx`** (needed for NativeWind’s `jsxImportSource`). Also avoid `expo.web.output: "server"` unless you need server routes on web; use `static` for store builds. Keep `node` ≥ `22.13.0` and `pnpm` pinned in `eas.json`.

Configure a Google Play service account JSON in EAS for automated submit, or upload the AAB manually from the build artifact page.

**Privacy policy URL (Play Console):** after deploying station-web, use your production origin + `/privacy`, e.g. `https://station-web-three.vercel.app/privacy` (same host as `EXPO_PUBLIC_STATION_WEB_URL`).