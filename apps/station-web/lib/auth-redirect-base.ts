/** Origin used in Supabase email links (confirm, reset). Prefer env on Vercel so links never fall back to localhost. */
export function authRedirectBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_STATION_WEB_URL?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:3000";
}