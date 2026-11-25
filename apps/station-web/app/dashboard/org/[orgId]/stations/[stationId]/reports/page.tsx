import { notFound, redirect } from "next/navigation";
import { MigrationRequiredNotice, getSchemaMigrationError } from "@/components/station/migration-required-notice";
import { StationReportsHub, type OutstandingCustomer } from "@/components/reports/station-reports-hub";
import type { OperationsReport } from "@/components/reports/reports-panel";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

function last30Days() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export default async function StationReportsPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const [{ data: station }, { data: org }] = await Promise.all([
    supabase
      .from("stations")
      .select("id, name, station_code")
      .eq("id", stationId)
      .eq("organisation_id", orgId)
      .maybeSingle(),
    supabase.from("organisations").select("name").eq("id", orgId).maybeSingle(),
  ]);
  if (!station) notFound();

  const range = last30Days();
  const reportQuery = await supabase.rpc("org_operations_report", {
    p_organisation_id: orgId,
    p_date_from: range.from,
    p_date_to: range.to,
    p_station_id: stationId,
    p_intent: "view",
  });

  const [{ data: customers }, { data: balances }, { data: fuelPrices }] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, customer_number, phone, payment_terms, credit_status")
      .eq("organisation_id", orgId)
      .order("name"),
    supabase.from("customer_balances").select("customer_id, balance").eq("organisation_id", orgId),
    supabase
      .from("station_fuel_products")
      .select("current_selling_price, current_purchase_price")
      .eq("station_id", stationId)
      .eq("active", true),
  ]);

  const balanceById = new Map(
    (balances ?? []).map((b) => [b.customer_id, Number(b.balance ?? 0)])
  );

  const allCustomers: OutstandingCustomer[] = (customers ?? [])
    .map((c) => ({
      id: c.id,
      customer_number: c.customer_number,
      name: c.name,
      phone: c.phone,
      payment_terms: c.payment_terms,
      credit_status: c.credit_status,
      balance: balanceById.get(c.id) ?? 0,
    }))
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));

  const outstandings = allCustomers.filter((c) => c.balance > 0);

  const fuelProducts = (fuelPrices ?? []).map((row) => ({
    sellPrice: row.current_selling_price != null ? Number(row.current_selling_price) : null,
    buyPrice: row.current_purchase_price != null ? Number(row.current_purchase_price) : null,
  }));

  const migrationError = getSchemaMigrationError([reportQuery]);
  const initialReport =
    !migrationError && reportQuery.data ? (reportQuery.data as OperationsReport) : null;

  const statementBasePath = `/dashboard/org/${orgId}/stations/${stationId}/credit/customers`;

  return (
    <div className="space-y-4">
      {migrationError ? (
        <MigrationRequiredNotice
          summary="Reports need the Phase 8 migration. Run supabase db push --remote, then reload."
          detail={migrationError}
        />
      ) : null}
      {!migrationError && reportQuery.error ? (
        <p className="text-sm text-red-600">{reportQuery.error.message}</p>
      ) : null}
      <StationReportsHub
        orgId={orgId}
        stationId={stationId}
        stationName={station.name}
        stationCode={station.station_code}
        orgName={org?.name ?? "Organisation"}
        reportReady={!migrationError}
        initialReport={initialReport}
        outstandings={outstandings}
        statementCustomers={allCustomers}
        fuelProducts={fuelProducts}
        statementBasePath={statementBasePath}
      />
    </div>
  );
}