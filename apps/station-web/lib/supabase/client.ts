import { createBrowserClient } from "@pampesa/supabase";
import { stationWebSupabaseEnv } from "./env";

export function createClient() {
  return createBrowserClient(stationWebSupabaseEnv());
}