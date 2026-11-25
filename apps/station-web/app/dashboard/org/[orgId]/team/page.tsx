import { TeamScreen } from "@/components/pump/accounts-screens";
import { renderOrgPumpAdminPage } from "@/lib/org-pump-admin-page";

type Props = { params: Promise<{ orgId: string }> };

export default async function OrgTeamPage({ params }: Props) {
  const { orgId } = await params;
  return renderOrgPumpAdminPage(orgId, (data) => <TeamScreen data={data} />);
}