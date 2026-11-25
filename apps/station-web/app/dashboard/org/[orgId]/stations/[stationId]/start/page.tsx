import { notFound } from "next/navigation";
import { StationOpeningWizard } from "@/components/station/station-opening-wizard";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationStartPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();

  const { data: station } = await supabase
    .from("stations")
    .select("id, name, opening_balances_recorded_at, money_locations_configured_at")
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();

  if (!station) notFound();

  const [{ data: fuelProducts }, { data: tanks }, { data: machines }, { data: moneyLocations }] = await Promise.all([
    supabase.from("fuel_products").select("id, name, product_code").eq("active", true).order("name"),
    supabase
      .from("tanks")
      .select("id, tank_number, fuel_product_id, capacity_litres, opening_stock_litres")
      .eq("station_id", stationId)
      .order("tank_number"),
    supabase
      .from("machines")
      .select("id, machine_number, name")
      .eq("station_id", stationId)
      .order("machine_number"),
    supabase
      .from("station_money_locations")
      .select(
        "id, kind, label, till_number, bank_name, account_number, machine_id, auto_settles_to_bank, auto_settle_bank_location_id, balance_kes"
      )
      .eq("station_id", stationId)
      .eq("active", true)
      .order("kind"),
  ]);

  return (
    <StationOpeningWizard
      orgId={orgId}
      stationId={stationId}
      stationName={station.name}
      fuelProducts={fuelProducts ?? []}
      tanks={tanks ?? []}
      machines={machines ?? []}
      moneyLocations={moneyLocations ?? []}
      moneyLocationsConfigured={Boolean(station.money_locations_configured_at)}
    />
  );
}