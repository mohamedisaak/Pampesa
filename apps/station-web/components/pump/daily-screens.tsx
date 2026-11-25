"use client";

import { useMemo } from "react";
import { BookOpen, Plus, Receipt, ShoppingCart } from "lucide-react";
import type { PumpSnapshot } from "@/lib/pump-station";
import { formatKes, formatLitres } from "@/lib/format-money";
import { BlueLink, EmptyState, pumpCard, StatCard } from "@/components/pump/pump-ui";
import { inPeriod, PeriodPills, usePeriod } from "@/components/pump/pump-client";

export function SalesScreen({ data }: { data: PumpSnapshot }) {
  const period = usePeriod(data.today);
  const rows = useMemo(
    () => data.sales.filter((sale) => inPeriod(sale.date, period.period, data.today, period.from, period.to)),
    [data, period]
  );
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const cash = rows.filter((row) => row.method === "cash").reduce((sum, row) => sum + row.amount, 0);
  const credit = rows.filter((row) => row.method === "credit").reduce((sum, row) => sum + row.amount, 0);
  const litres = rows.reduce((sum, row) => sum + (row.litres ?? 0), 0);
  const dated = data.sales.some((sale) => sale.date);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Sales</h1>
          <p className="text-sm text-slate-500">Record fuel and product sales</p>
        </div>
        <div className="flex gap-2">
          <BlueLink href={`${data.basePath}/shifts`}>
            <Plus className="h-4 w-4" /> New sale
          </BlueLink>
        </div>
      </div>
      <PeriodPills
        value={period.period}
        onChange={period.setPeriod}
        from={period.from}
        to={period.to}
        onFrom={period.setFrom}
        onTo={period.setTo}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-orange-50 text-orange-500" value={formatKes(dated && period.period === "today" ? data.todaySales : total)} label="Total sales" hint={`${rows.length} sales`} />
        <StatCard icon={<WalletIcon />} iconClass="bg-emerald-50 text-emerald-600" value={formatKes(dated && period.period === "today" ? data.todayCash : cash)} label="Cash sales" hint="Cash and M-Pesa" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-indigo-50 text-indigo-500" value={formatKes(dated && period.period === "today" ? data.todayCredit : credit)} label="Credit sales" hint="Sold on credit" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-sky-50 text-sky-600" value={formatLitres(dated && period.period === "today" ? data.todayLitres : litres)} label="Total quantity" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-orange-50 text-orange-500" value={formatKes(rows.length ? total / rows.length : 0)} label="Average sale" />
      </div>
      <section className={pumpCard}>
        {rows.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-10 w-10" />}
            title="No sales yet. Make your first sale."
            action={
              <BlueLink href={`${data.basePath}/shifts`}>
                <Plus className="h-4 w-4" /> New sale
              </BlueLink>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((sale) => (
              <li key={sale.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-orange-50 text-orange-500">
                    <Receipt className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{sale.title}</p>
                    <p className="text-xs text-slate-400">{sale.detail}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-900">{formatKes(sale.amount)}</p>
                  <span className={sale.method === "credit" ? "text-[11px] font-medium text-amber-600" : "text-[11px] font-medium text-emerald-600"}>
                    {sale.method === "credit" ? "Credit" : "Cash"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function WalletIcon() {
  return <Receipt className="h-4 w-4" />;
}

export function DaybookScreen({ data }: { data: PumpSnapshot }) {
  const period = usePeriod(data.today);
  const expenses = data.expenseRows.filter(
    (row) => row.status !== "rejected" && inPeriod(row.expense_date, period.period, data.today, period.from, period.to)
  );
  const sales = data.sales.filter((row) => inPeriod(row.date, period.period, data.today, period.from, period.to));
  const purchases = data.purchases.filter((row) => inPeriod(row.date, period.period, data.today, period.from, period.to));
  const moneyIn = sales.filter((s) => s.method === "cash").reduce((sum, s) => sum + s.amount, 0);
  const moneyOut = expenses.reduce((sum, row) => sum + Number(row.amount), 0) + purchases.reduce((sum, row) => sum + row.amount, 0);
  const saleTotal = sales.reduce((sum, row) => sum + row.amount, 0);
  const purchaseTotal = purchases.reduce((sum, row) => sum + row.amount, 0);
  const entries = [
    ...sales.map((s) => ({ id: s.id, title: s.title, detail: s.detail, amount: s.amount, kind: "in" as const })),
    ...expenses.map((e) => ({ id: e.id, title: e.title, detail: e.expense_date, amount: Number(e.amount), kind: "out" as const })),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Day book</h1>
          <p className="text-sm text-slate-500">All money in and out for the period</p>
        </div>
      </div>
      <PeriodPills value={period.period} onChange={period.setPeriod} from={period.from} to={period.to} onFrom={period.setFrom} onTo={period.setTo} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={<WalletIcon />} iconClass="bg-emerald-50 text-emerald-600" value={formatKes(moneyIn)} label="Money in" hint="Cash received" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-rose-50 text-rose-500" value={formatKes(moneyOut)} label="Money out" hint="Cash paid out" />
        <StatCard icon={<WalletIcon />} iconClass="bg-emerald-50 text-emerald-600" value={formatKes(moneyIn - moneyOut)} label="Net cash" hint="Cash in minus cash out" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-orange-50 text-orange-500" value={formatKes(saleTotal)} label="Total sales" />
        <StatCard icon={<ShoppingCart className="h-4 w-4" />} iconClass="bg-blue-50 text-[#2f6fed]" value={formatKes(purchaseTotal)} label="Total purchases" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-rose-50 text-rose-500" value={formatKes(expenses.reduce((s, e) => s + Number(e.amount), 0))} label="Expenses" />
      </div>
      <section className={pumpCard}>
        {entries.length === 0 ? (
          <EmptyState icon={<BookOpen className="h-10 w-10" />} title="No entries for this period" hint="Try a wider date range." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-800">{entry.title}</p>
                  <p className="text-xs text-slate-400">{entry.detail}</p>
                </div>
                <p className={entry.kind === "in" ? "text-sm font-semibold text-emerald-600" : "text-sm font-semibold text-rose-500"}>
                  {entry.kind === "in" ? "+" : "−"}
                  {formatKes(entry.amount)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
