import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getSchemaMigrationError,
  MigrationRequiredNotice,
} from "@/components/station/migration-required-notice";
import { CustomersPanel, type CustomerRow } from "@/components/credit/customers-panel";
import { loadCustomerVehicleMap } from "@/lib/load-customer-vehicle-map";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string }> };

export default async function CreditCustomersPage({ params }: Props) {
  const { orgId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: org, error: orgError } = await supabase
    .from("organisations")
    .select("id, name")
    .eq("id", orgId)
    .maybeSingle();
  if (orgError || !org) notFound();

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

  return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Credit customers</CardTitle>
            <CardDescription>
              Register customers, approve credit limits, record payments, and view statements. Credit on a
              shift must use an approved customer — litres are not deducted from tanks twice.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {migrationError && (
              <MigrationRequiredNotice
                summary="Credit management needs Phase 5 tables. Run supabase db push --remote, then reload."
                detail={migrationError}
              />
            )}
            {!migrationError && <CustomersPanel orgId={orgId} customers={rows} />}
          </CardContent>
        </Card>
      </div>
  );
}