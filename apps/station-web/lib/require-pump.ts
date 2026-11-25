import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadPumpSnapshot, type PumpSnapshot } from "@/lib/pump-station";

export async function requirePump(orgId: string, stationId: string): Promise<PumpSnapshot> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");
  const data = await loadPumpSnapshot(supabase, orgId, stationId);
  if (!data) notFound();
  return data;
}
