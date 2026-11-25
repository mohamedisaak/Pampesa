import { Fuel } from "lucide-react";
import { ExpensesPanel } from "@/components/expenses/expenses-panel";
import { requirePump } from "@/lib/require-pump";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function CategoriesPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const data = await requirePump(orgId, stationId);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Categories</h1>
        <p className="text-sm text-slate-500">Group your products and expenses</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="font-semibold text-slate-900">Product categories</p>
              <p className="text-xs text-slate-400">For petrol, diesel, lubricants and more</p>
            </div>
          </div>
          {data.products.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-slate-400">
              <Fuel className="mb-2 h-8 w-8" />
              <p className="text-sm">No categories yet</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.products.map((product) => (
                <li key={product.id} className="flex items-center justify-between py-2 text-sm">
                  <span>{product.name}</span>
                  <span className="text-xs text-slate-400">Fuel</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <ExpensesPanel
            orgId={orgId}
            stations={[{ id: data.stationId, name: data.stationName }]}
            suppliers={data.supplierRows}
            categories={data.categoryRows}
            expenses={data.expenseRows}
            focusStationId={stationId}
            section="categories"
          />
        </section>
      </div>
    </div>
  );
}
