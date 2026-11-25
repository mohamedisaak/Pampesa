import { InventoryPanel } from "@/components/inventory/inventory-panel";
import { TanksScreen } from "@/components/pump/inventory-screens";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function TanksPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const data = await requirePump(orgId, stationId);
  return (
    <div className="space-y-6">
      <TanksScreen data={data} />
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <InventoryPanel
          orgId={orgId}
          stationId={stationId}
          tanks={data.inventoryTanks}
          movements={data.movements}
          fuelSuppliers={data.fuelSuppliers}
          showVisual={false}
        />
      </section>
    </div>
  );
}
