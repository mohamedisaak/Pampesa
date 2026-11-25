import { notFound, redirect } from "next/navigation";
import { DashboardNavHydrate } from "@/components/layout/dashboard-nav-context";
import { createClient } from "@/lib/supabase/server";
import { fetchOrgPermissions, isAttendantOnlyWebUser } from "@/lib/org-permissions";

type Props = {
  children: React.ReactNode;
  params: Promise<{ orgId: string }>;
};

export default async function OrganisationDashboardLayout({ children, params }: Props) {
  const { orgId } = await params;
  const supabase = await createClient();

  const { data: org, error: orgError } = await supabase
    .from("organisations")
    .select("id, name")
    .eq("id", orgId)
    .maybeSingle();

  if (orgError || !org) {
    notFound();
  }

  const permissions = await fetchOrgPermissions(supabase, orgId);
  if (isAttendantOnlyWebUser(permissions)) {
    redirect("/dashboard/attendant");
  }

  const { data: stations } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("organisation_id", orgId)
    .order("name");

  return (
    <>
      <DashboardNavHydrate
        partial={{
          orgId,
          orgName: org.name,
          stations: stations ?? [],
        }}
      />
      {children}
    </>
  );
}