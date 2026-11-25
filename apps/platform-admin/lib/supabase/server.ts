import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { platformAdminSupabaseEnv } from "./env";

export async function createClient() {
  const cookieStore = await cookies();
  const env = platformAdminSupabaseEnv();

  return createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          /* middleware refreshes session */
        }
      },
    },
  });
}