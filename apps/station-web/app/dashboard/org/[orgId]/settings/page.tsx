import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string }> };

export default async function OrgSettingsPage({ params }: Props) {
  const { orgId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: org } = await supabase.from("organisations").select("id, name").eq("id", orgId).maybeSingle();
  if (!org) notFound();

  const { data: stations } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("organisation_id", orgId)
    .order("name");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          Station setup (tanks, pumps, prices, staff) is per site. Choose a station to configure.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{org.name}</CardTitle>
          <CardDescription>Stations in this organisation</CardDescription>
        </CardHeader>
        <CardContent>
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
                  <Link href={`/dashboard/org/${orgId}/stations/${s.id}/settings`}>
                    <Button variant="outline" size="default">
                      Configure
                    </Button>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No stations yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}