import { redirect } from "next/navigation";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function LegacyAccountsPage({ params }: Props) {
  const { orgId, stationId } = await params;
  redirect(`/dashboard/org/${orgId}/stations/${stationId}/profit`);
}