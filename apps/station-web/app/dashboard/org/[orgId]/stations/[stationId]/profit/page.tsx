import { StationProfitScreen } from "@/components/pump/station-profit";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationProfitPage({ params }: Props) {
  const { orgId, stationId } = await params;
  return <StationProfitScreen data={await requirePump(orgId, stationId)} />;
}