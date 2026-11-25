import type { SupabaseClient } from "@supabase/supabase-js";

export type ManagerStation = { id: string; name: string; station_code: string };

export type ManagerBootstrap = {
  orgId: string;
  orgName: string;
  stations: ManagerStation[];
};

export async function loadManagerBootstrap(supabase: SupabaseClient): Promise<ManagerBootstrap | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: memberships } = await supabase
    .from("organisation_members")
    .select("organisation_id, organisations ( id, name )")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1);

  const row = memberships?.[0];
  if (!row) return null;

  const rawOrg = row.organisations;
  const org = Array.isArray(rawOrg) ? rawOrg[0] : rawOrg;
  if (!org || typeof org !== "object" || !("id" in org)) return null;

  const orgId = String(org.id);
  const orgName = "name" in org ? String(org.name) : "Organisation";

  const { data: stations } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("organisation_id", orgId)
    .order("name");

  return {
    orgId,
    orgName,
    stations: (stations ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      station_code: s.station_code,
    })),
  };
}