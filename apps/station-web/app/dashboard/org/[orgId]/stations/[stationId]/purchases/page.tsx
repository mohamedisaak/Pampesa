import { PurchasesScreen } from "@/components/pump/inventory-screens";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function PurchasesPage({ params }: Props) {
  const { orgId, stationId } = await params;
  return <PurchasesScreen data={await requirePump(orgId, stationId)} />;
}
