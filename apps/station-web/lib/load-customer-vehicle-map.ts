import { createClient } from "@/lib/supabase/server";

export async function loadCustomerVehicleMap(orgId: string): Promise<Map<string, string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_vehicles")
    .select("customer_id, registration")
    .eq("organisation_id", orgId)
    .order("registration");

  const map = new Map<string, string[]>();
  if (error || !data) return map;

  for (const row of data) {
    const list = map.get(row.customer_id) ?? [];
    list.push(row.registration);
    map.set(row.customer_id, list);
  }
  return map;
}