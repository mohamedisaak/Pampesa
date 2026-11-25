import { DaybookScreen } from "@/components/pump/daily-screens";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function DaybookPage({ params }: Props) {
  const { orgId, stationId } = await params;
  return <DaybookScreen data={await requirePump(orgId, stationId)} />;
}
