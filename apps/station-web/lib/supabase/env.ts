import { getSupabasePublicEnv } from "@pampesa/supabase";

export function stationWebSupabaseEnv() {
  return getSupabasePublicEnv(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    "station-web"
  );
}