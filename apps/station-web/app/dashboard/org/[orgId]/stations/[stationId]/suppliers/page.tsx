import { ExpensesPanel } from "@/components/expenses/expenses-panel";
import { MigrationRequiredNotice } from "@/components/station/migration-required-notice";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function SuppliersPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const data = await requirePump(orgId, stationId);
  return (
    <div className="space-y-4">
      {data.migrationError ? <MigrationRequiredNotice detail={data.migrationError} /> : null}
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Suppliers</h1>
        <p className="text-sm text-slate-500">Who you buy fuel and stock from</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xl font-semibold">{data.supplierRows.length}</p>
          <p className="text-sm text-slate-500">Suppliers</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xl font-semibold">KSh {data.payable.toLocaleString("en-KE")}</p>
          <p className="text-sm text-slate-500">Total payable</p>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <ExpensesPanel
          orgId={orgId}
          stations={[{ id: data.stationId, name: data.stationName }]}
          suppliers={data.supplierRows}
          categories={data.categoryRows}
          expenses={data.expenseRows}
          focusStationId={stationId}
          section="suppliers"
        />
      </div>
    </div>
  );
}
