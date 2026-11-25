export type SupabasePublicEnv = {
  url: string;
  anonKey: string;
};

export function getSupabasePublicEnv(
  urlVar: string | undefined,
  keyVar: string | undefined,
  label: string
): SupabasePublicEnv {
  if (!urlVar || !keyVar) {
    throw new Error(`${label}: missing Supabase URL or anon/publishable key`);
  }
  return { url: urlVar, anonKey: keyVar };
}