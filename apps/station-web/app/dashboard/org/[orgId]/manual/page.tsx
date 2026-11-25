import { ManualScreen } from "@/components/pump/accounts-screens";
import { getOrgDefaultStationId } from "@/lib/org-default-station";
import { createClient } from "@/lib/supabase/server";
import { orgBase, stationBase } from "@/lib/dashboard-nav";

type Props = { params: Promise<{ orgId: string }> };

export default async function OrgManualPage({ params }: Props) {
  const { orgId } = await params;
  const supabase = await createClient();
  const stationId = await getOrgDefaultStationId(supabase, orgId);
  const basePath = stationId ? stationBase(orgId, stationId) : orgBase(orgId);
  return <ManualScreen basePath={basePath} />;
}