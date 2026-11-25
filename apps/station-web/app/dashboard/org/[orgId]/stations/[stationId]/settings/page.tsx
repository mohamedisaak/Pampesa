import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getSchemaMigrationError,
  MigrationRequiredNotice,
} from "@/components/station/migration-required-notice";
import { StationMoneyLocationsPanel } from "@/components/station/station-money-locations-panel";
import { StationSetupPanel } from "@/components/station/station-setup-panel";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationSettingsPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: station, error } = await supabase
    .from("stations")
    .select("id, organisation_id, name, station_code, status, address, county, town")
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();

  if (error || !station) notFound();

  const moneyLocationsQuery = supabase
    .from("station_money_locations")
    .select(
      "id, kind, label, till_number, bank_name, account_number, machine_id, auto_settles_to_bank, auto_settle_bank_location_id, balance_kes"
    )
    .eq("station_id", stationId)
    .eq("active", true)
    .order("kind");

  const setupQueries = await Promise.all([
    supabase.from("fuel_products").select("id, product_code, name").eq("active", true).order("name"),
    supabase
      .from("station_fuel_products")
      .select("id, fuel_product_id, current_selling_price, current_purchase_price, active")
      .eq("station_id", stationId),
    supabase
      .from("tanks")
      .select("id, tank_number, fuel_product_id, capacity_litres, opening_stock_litres, current_stock_litres")
      .eq("station_id", stationId)
      .order("tank_number"),
    supabase
      .from("machines")
      .select("id, machine_number, name, nozzle_count")
      .eq("station_id", stationId)
      .order("machine_number"),
    supabase
      .from("nozzles")
      .select("id, machine_id, nozzle_number, fuel_product_id, current_tank_id")
      .eq("station_id", stationId)
      .order("nozzle_number"),
    supabase
      .from("employees")
      .select("id, employee_number, full_name, status, email, user_id")
      .eq("organisation_id", orgId)
      .eq("status", "active")
      .order("full_name"),
    supabase.from("employee_station_assignments").select("employee_id").eq("station_id", stationId),
    moneyLocationsQuery,
  ]);

  const migrationError = getSchemaMigrationError(setupQueries);
  const [
    { data: fuelProducts },
    { data: stationFuelProducts },
    { data: tanks },
    { data: machines },
    { data: nozzles },
    { data: employees },
    { data: assignments },
    { data: moneyLocations },
  ] = setupQueries;

  const assignedEmployeeIds = (assignments ?? []).map((a) => a.employee_id);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">Prices, tanks, machines, nozzles, and staff for {station.name}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>
            {station.name}{" "}
            <span className="text-base font-normal text-muted-foreground">({station.station_code})</span>
          </CardTitle>
          <CardDescription>Configure fuel prices, tanks, pump machines, nozzles, and employees.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {migrationError && <MigrationRequiredNotice detail={migrationError} />}
          <StationSetupPanel
            orgId={orgId}
            stationId={stationId}
            fuelProducts={fuelProducts ?? []}
            stationFuelProducts={(stationFuelProducts ?? []).map((row) => ({
              ...row,
              current_selling_price: String(row.current_selling_price),
              current_purchase_price:
                row.current_purchase_price != null ? String(row.current_purchase_price) : null,
            }))}
            tanks={(tanks ?? []).map((t) => ({
              ...t,
              capacity_litres: String(t.capacity_litres),
              opening_stock_litres: String(t.opening_stock_litres ?? "0"),
              current_stock_litres: String(t.current_stock_litres ?? "0"),
            }))}
            machines={machines ?? []}
            nozzles={nozzles ?? []}
            employees={employees ?? []}
            assignedEmployeeIds={assignedEmployeeIds}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Cash, M-Pesa & banks</CardTitle>
          <CardDescription>
            Balances by location and transfers (banking cash, clearing tills). Tills marked auto-settle skip manual
            till→bank moves unless you override.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {migrationError ? (
            <MigrationRequiredNotice detail={migrationError} />
          ) : (
            <StationMoneyLocationsPanel
              orgId={orgId}
              stationId={stationId}
              locations={(moneyLocations ?? []).map((row) => ({
                ...row,
                balance_kes: String(row.balance_kes),
              }))}
              machines={machines ?? []}
              mode="manage"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
