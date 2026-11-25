import type { PumpSnapshot } from "@/lib/pump-station";
import { formatKes, formatLitres } from "@/lib/format-money";
import { pumpCard } from "@/components/pump/pump-ui";

export function StationProfitScreen({ data }: { data: PumpSnapshot }) {
  const net = data.monthNetProfit;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Profit</h1>
        <p className="text-sm text-slate-500">
          Fuel margin per litre (selling price − buying price) minus wages, utilities, repairs, and other
          expenses.
        </p>
      </div>

      <section className={pumpCard + " p-5"}>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">This month</p>
        <p className={`mt-2 text-3xl font-bold ${net >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
          {formatKes(net)}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          After {formatLitres(data.monthLitres)} sold at ~{formatKes(data.avgMarginPerLitre)}/L margin and{" "}
          {formatKes(data.monthExpenses)} running costs
        </p>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className={pumpCard + " p-4"}>
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Fuel margin</h2>
          <ProfitLine label="Litres sold" amount={data.monthLitres} format="litres" tone="muted" />
          <ProfitLine
            label="Gross fuel profit"
            amount={data.monthFuelGrossProfit}
            tone="positive"
            hint="Sales − (litres × buy price). Set buy & sell prices under Products."
          />
          <ProfitLine label="Operating expenses" amount={-data.monthExpenses} hint="Wages, power, misc, repairs…" />
          <ProfitLine label="Net profit" amount={data.monthNetProfit} strong />
        </section>
        <section className={pumpCard + " p-4"}>
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Debt &amp; stock</h2>
          <ProfitLine
            label="Fuel supplier debt"
            amount={data.fuelSupplierDebtOwed}
            tone="muted"
            hint={
              data.openingSupplierDebt > 0
                ? `Includes ${formatKes(data.openingSupplierDebt)} recorded at setup`
                : "Owed to fuel suppliers only — not taken off profit above"
            }
          />
          <ProfitLine
            label="Customer credit (owed to you)"
            amount={data.customerDebtOwed}
            tone="muted"
            hint="For reference only"
          />
          <ProfitLine label="Fuel in tanks (stock value)" amount={data.stockValue} tone="muted" />
        </section>
      </div>

      {data.monthExpenses > 0 && data.expenseByCategory.length > 0 ? (
        <section className={pumpCard + " p-4"}>
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Expenses this month</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {data.expenseByCategory
              .filter((row) => row.amount > 0)
              .slice(0, 8)
              .map((row) => (
                <li key={row.name} className="flex justify-between py-2">
                  <span className="text-slate-700">{row.name}</span>
                  <span className="font-medium text-slate-900">{formatKes(row.amount)}</span>
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      <section className={pumpCard + " p-4"}>
        <h2 className="mb-2 text-sm font-semibold text-slate-800">Today</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <MiniStat label="Litres" value={formatLitres(data.todayLitres)} />
          <MiniStat label="Fuel margin" value={formatKes(data.todayFuelGrossProfit)} />
          <MiniStat label="Net profit" value={formatKes(data.todayNetProfit)} />
        </div>
      </section>
    </div>
  );
}

function ProfitLine({
  label,
  amount,
  hint,
  strong,
  tone,
  format = "kes",
}: {
  label: string;
  amount: number;
  hint?: string;
  strong?: boolean;
  tone?: "positive" | "muted";
  format?: "kes" | "litres";
}) {
  const display =
    format === "litres"
      ? formatLitres(amount)
      : amount < 0
        ? `− ${formatKes(Math.abs(amount))}`
        : formatKes(amount);
  const color =
    tone === "positive"
      ? "text-emerald-600"
      : tone === "muted"
        ? "text-slate-700"
        : amount < 0
          ? "text-rose-600"
          : "text-slate-900";
  return (
    <div
      className={`flex items-start justify-between gap-3 py-2 ${strong ? "border-t border-slate-100 pt-3 font-semibold" : ""}`}
    >
      <div>
        <p className={`text-sm ${strong ? "font-semibold text-slate-900" : "text-slate-700"}`}>{label}</p>
        {hint ? <p className="text-xs text-slate-400">{hint}</p> : null}
      </div>
      <p className={`text-sm tabular-nums ${color} ${strong ? "font-semibold" : "font-medium"}`}>{display}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-sm font-bold text-slate-900">{value}</p>
    </div>
  );
}