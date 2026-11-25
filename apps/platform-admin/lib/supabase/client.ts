import { createBrowserClient } from "@pampesa/supabase";
import { platformAdminSupabaseEnv } from "./env";

export function createClient() {
  return createBrowserClient(platformAdminSupabaseEnv());
}