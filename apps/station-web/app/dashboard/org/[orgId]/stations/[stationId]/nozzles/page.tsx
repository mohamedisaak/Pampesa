import { NozzlesScreen } from "@/components/pump/inventory-screens";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function NozzlesPage({ params }: Props) {
  const { orgId, stationId } = await params;
  return <NozzlesScreen data={await requirePump(orgId, stationId)} />;
}
