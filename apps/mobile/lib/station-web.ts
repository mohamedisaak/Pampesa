/** Public URL of the station-web app (e.g. https://app.pampesa.ke or http://192.168.x.x:3000 for dev). */
export function stationWebBaseUrl(): string | null {
  const raw = process.env.EXPO_PUBLIC_STATION_WEB_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/$/, "");
}

export function privacyPolicyUrl(): string | null {
  const base = stationWebBaseUrl();
  return base ? `${base}/privacy` : null;
}

export function stationWebHandoffUrl(accessToken: string, refreshToken: string, nextPath = "/dashboard") {
  const base = stationWebBaseUrl();
  if (!base) return null;
  const next = encodeURIComponent(nextPath.startsWith("/") ? nextPath : `/${nextPath}`);
  const hash = new URLSearchParams({
    access_token: accessToken,
    refresh_token: refreshToken,
  }).toString();
  return `${base}/auth/mobile-handoff?next=${next}#${hash}`;
}