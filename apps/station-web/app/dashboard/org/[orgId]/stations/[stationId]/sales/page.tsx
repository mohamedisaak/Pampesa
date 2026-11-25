import { SalesScreen } from "@/components/pump/daily-screens";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function SalesPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const data = await requirePump(orgId, stationId);
  return <SalesScreen data={data} />;
}
