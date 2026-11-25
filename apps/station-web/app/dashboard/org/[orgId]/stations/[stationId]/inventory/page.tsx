import { redirect } from "next/navigation";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function InventoryRedirect({ params }: Props) {
  const { orgId, stationId } = await params;
  redirect(`/dashboard/org/${orgId}/stations/${stationId}/tanks`);
}
