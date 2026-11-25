import { getSupabasePublicEnv } from "@pampesa/supabase";

export function platformAdminSupabaseEnv() {
  return getSupabasePublicEnv(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    "platform-admin"
  );
}