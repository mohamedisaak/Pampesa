import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MigrationRequiredNotice, getSchemaMigrationError } from "@/components/station/migration-required-notice";
import { ReportsPanel, type OperationsReport, type StationOption } from "@/components/reports/reports-panel";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string }> };

function last30Days() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export default async function OrgReportsPage({ params }: Props) {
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

  const { data: stations } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("organisation_id", orgId)
    .order("name");

  const range = last30Days();
  const reportQuery = await supabase.rpc("org_operations_report", {
    p_organisation_id: orgId,
    p_date_from: range.from,
    p_date_to: range.to,
    p_intent: "view",
  });

  const migrationError = getSchemaMigrationError([reportQuery]);
  const initialReport =
    !migrationError && reportQuery.data ? (reportQuery.data as OperationsReport) : null;

  const stationOptions: StationOption[] = (stations ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    station_code: s.station_code,
  }));

  return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Organisation reports</CardTitle>
            <CardDescription>
              Roll-up across every station — fuel sales, cash variances, <strong>outstanding credit</strong>, expenses
              by category, and deliveries. Filter one station or view the whole organisation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {migrationError && (
              <MigrationRequiredNotice
                summary="Reports need the Phase 8 migration. Run supabase db push --remote, then reload."
                detail={migrationError}
              />
            )}
            {!migrationError && reportQuery.error && (
              <p className="mb-4 text-sm text-red-600">{reportQuery.error.message}</p>
            )}
            <ReportsPanel
              orgId={orgId}
              stations={stationOptions}
              initialReport={initialReport}
              reportReady={!migrationError}
            />
          </CardContent>
        </Card>
      </div>
  );
}