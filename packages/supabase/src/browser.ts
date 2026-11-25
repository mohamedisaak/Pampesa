import { createBrowserClient as createBrowserClientSSR } from "@supabase/ssr";
import type { SupabasePublicEnv } from "./env";

export type { Database } from "./database";

export function createBrowserClient(env: SupabasePublicEnv) {
  return createBrowserClientSSR(env.url, env.anonKey);
}