import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;

export function createClient() {
  if (!url || !anonKey) {
    throw new Error("Missing EXPO_PUBLIC_SUPABASE_* environment variables");
  }
  if (!client) {
    client = createSupabaseClient(url, anonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}