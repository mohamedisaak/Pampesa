import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InviteMemberForm } from "@/components/org/invite-member-form";
import { CreateStationForm } from "@/components/station/create-station-form";
import { OrgReportSummary, type OperationsReport } from "@/components/reports/reports-panel";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string }> };

export default async function OrganisationDashboardPage({ params }: Props) {
  const { orgId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: org, error } = await supabase
    .from("organisations")
    .select("id, name, contact_email, status")
    .eq("id", orgId)
    .maybeSingle();

  if (error || !org) notFound();

  const { data: stations } = await supabase
    .from("stations")
    .select("id, name, station_code, status")
    .eq("organisation_id", orgId)
    .order("name");

  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 7);
  const { data: weekReport } = await supabase.rpc("org_operations_report", {
    p_organisation_id: orgId,
    p_date_from: from.toISOString().slice(0, 10),
    p_date_to: to.toISOString().slice(0, 10),
    p_intent: "view",
  });

  return (
      <div className="space-y-4">
        {weekReport && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Last 7 days</CardTitle>
              <CardDescription>From locked shifts and current credit balances.</CardDescription>
            </CardHeader>
            <CardContent>
              <OrgReportSummary report={weekReport as OperationsReport} />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>{org.name}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {stations && stations.length > 0 ? (
              <ul className="space-y-2">
                {stations.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-3 text-sm"
                  >
                    <span>
                      <span className="font-medium">{s.name}</span> ({s.station_code})
                    </span>
                    <Link href={`/dashboard/org/${orgId}/stations/${s.id}`}>
                      <Button variant="outline" size="default">
                        Configure
                      </Button>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No stations yet — create your first one below.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add station</CardTitle>
            <CardDescription>Each petrol station has its own tanks, machines, and staff.</CardDescription>
          </CardHeader>
          <CardContent>
            <CreateStationForm orgId={orgId} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Invite a team member</CardTitle>
          </CardHeader>
          <CardContent>
            <InviteMemberForm orgId={orgId} />
          </CardContent>
        </Card>
      </div>
  );
}