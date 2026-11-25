import { MachinesScreen } from "@/components/pump/inventory-screens";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function MachinesPage({ params }: Props) {
  const { orgId, stationId } = await params;
  return <MachinesScreen data={await requirePump(orgId, stationId)} />;
}
