import type { SupabaseClient } from "@supabase/supabase-js";

/** First station by name — used for org-wide admin screens that still use pump snapshot data. */
export async function getOrgDefaultStationId(
  supabase: SupabaseClient,
  orgId: string
): Promise<string | null> {
  const { data } = await supabase
    .from("stations")
    .select("id")
    .eq("organisation_id", orgId)
    .order("name")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}