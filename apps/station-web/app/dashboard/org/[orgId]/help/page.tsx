import { HelpScreen } from "@/components/pump/accounts-screens";

type Props = { params: Promise<{ orgId: string }> };

export default async function OrgHelpPage({ params }: Props) {
  await params;
  return <HelpScreen />;
}