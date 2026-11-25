import { SubscriptionScreen } from "@/components/pump/accounts-screens";

type Props = { params: Promise<{ orgId: string }> };

export default async function OrgSubscriptionPage({ params }: Props) {
  await params;
  return <SubscriptionScreen />;
}