import { ProductsScreen } from "@/components/pump/inventory-screens";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function ProductsPage({ params }: Props) {
  const { orgId, stationId } = await params;
  return <ProductsScreen data={await requirePump(orgId, stationId)} />;
}
