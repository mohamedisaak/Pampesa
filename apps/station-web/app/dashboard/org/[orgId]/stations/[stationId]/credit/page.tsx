import { notFound, redirect } from "next/navigation";
import {
  getSchemaMigrationError,
  MigrationRequiredNotice,
} from "@/components/station/migration-required-notice";
import { CustomersPanel, type CustomerRow } from "@/components/credit/customers-panel";
import { loadCustomerVehicleMap } from "@/lib/load-customer-vehicle-map";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationCreditPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: station, error: stationError } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();
  if (stationError || !station) notFound();

  const queries = await Promise.all([
    supabase
      .from("customers")
      .select("id, customer_number, name, phone, credit_status, credit_limit")
      .eq("organisation_id", orgId)
      .order("name"),
    supabase.from("customer_balances").select("customer_id, balance").eq("organisation_id", orgId),
  ]);

  const migrationError = getSchemaMigrationError(queries);
  const [{ data: customers }, { data: balances }] = queries;
  const balanceByCustomer = new Map(
    (balances ?? []).map((b) => [b.customer_id, String(b.balance ?? "0")])
  );

  const vehicleMap = migrationError ? new Map<string, string[]>() : await loadCustomerVehicleMap(orgId);

  const rows: CustomerRow[] =
    customers?.map((c) => ({
      id: c.id,
      customer_number: c.customer_number,
      name: c.name,
      phone: c.phone,
      credit_status: c.credit_status,
      credit_limit: String(c.credit_limit),
      balance: balanceByCustomer.get(c.id) ?? "0.00",
      vehicles: vehicleMap.get(c.id) ?? [],
    })) ?? [];

  const statementBasePath = `/dashboard/org/${orgId}/stations/${stationId}/credit/customers`;

  return (
    <div className="space-y-4">
      {migrationError && (
        <MigrationRequiredNotice
          summary="Credit management needs Phase 5 tables. Run supabase db push --remote, then reload."
          detail={migrationError}
        />
      )}
      {!migrationError && (
        <CustomersPanel orgId={orgId} customers={rows} statementBasePath={statementBasePath} />
      )}
    </div>
  );
}