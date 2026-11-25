import Link from "next/link";
import {
  Droplets,
  Fuel,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { PumpSnapshot } from "@/lib/pump-station";
import { formatKes, formatLitres } from "@/lib/format-money";
import { EmptyState, pumpCard, StatCard } from "@/components/pump/pump-ui";

export function StationHome({ data }: { data: PumpSnapshot }) {
  const profitToday = data.todayNetProfit;
  const profitMonth = data.monthNetProfit;
  const maxTrend = Math.max(...data.trend.map((p) => p.amount), 1);
  const recent = data.sales.slice(0, 8);
  const top = data.products.slice(0, 4);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Action href={`${data.basePath}/sales`} icon={<Receipt className="h-5 w-5" />} tint="bg-orange-50 text-orange-500" label="New sale" />
        <Action href={`${data.basePath}/purchases`} icon={<ShoppingCart className="h-5 w-5" />} tint="bg-blue-50 text-[#2f6fed]" label="New purchase" />
        <Action href={`${data.basePath}/credit`} icon={<Wallet className="h-5 w-5" />} tint="bg-emerald-50 text-emerald-600" label="Receive payment" />
        <Action href={`${data.basePath}/expenses`} icon={<Receipt className="h-5 w-5" />} tint="bg-rose-50 text-rose-500" label="Add expense" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<TrendingUp className="h-4 w-4" />}
          iconClass="bg-orange-50 text-orange-500"
          value={formatKes(data.todaySales)}
          label="Total sales"
          hint={`${formatLitres(data.todayLitres)} · ${data.sales.filter((s) => s.date === data.today || !s.date).length} sales`}
        />
        <StatCard icon={<Wallet className="h-4 w-4" />} iconClass="bg-sky-50 text-sky-600" value={formatKes(data.todayCash)} label="Cash sales" hint="Cash and M-Pesa" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-indigo-50 text-indigo-500" value={formatKes(data.todayCredit)} label="Credit sales" hint="Sold on credit today" />
        <StatCard
          icon={<TrendingUp className="h-4 w-4" />}
          iconClass="bg-emerald-50 text-emerald-600"
          value={formatKes(profitToday)}
          label="Est. profit today"
          hint={`Margin ≈ ${formatKes(data.avgMarginPerLitre)}/L · month ${formatKes(profitMonth)}`}
        />
        <StatCard icon={<Fuel className="h-4 w-4" />} iconClass="bg-amber-50 text-amber-600" value={formatKes(data.dealerMargin)} label="Dealer margin" hint="Sell price minus cost" />
        <StatCard icon={<ShoppingCart className="h-4 w-4" />} iconClass="bg-blue-50 text-[#2f6fed]" value={formatKes(data.todayPurchases)} label="Total purchases" hint="Deliveries today" />
        <StatCard icon={<Receipt className="h-4 w-4" />} iconClass="bg-rose-50 text-rose-500" value={formatKes(data.todayExpenses)} label="Expenses" hint="Recorded today" />
        <StatCard icon={<Wallet className="h-4 w-4" />} iconClass="bg-emerald-50 text-emerald-600" value={formatKes(data.todayCash - data.todayExpenses)} label="Net cash" hint="Cash in minus cash out" />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className={pumpCard + " flex items-center justify-between px-5 py-4"}>
          <div>
            <p className="text-xl font-semibold text-slate-900">{formatKes(data.customerDebtOwed)}</p>
            <p className="text-sm text-slate-500">Customer debt (credit)</p>
          </div>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
            <Wallet className="h-5 w-5" />
          </span>
        </div>
        <div className={pumpCard + " flex items-center justify-between px-5 py-4"}>
          <div>
            <p className="text-xl font-semibold text-slate-900">{formatKes(data.fuelSupplierDebtOwed)}</p>
            <p className="text-sm text-slate-500">Fuel supplier debt</p>
          </div>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-50 text-rose-500">
            <ShoppingCart className="h-5 w-5" />
          </span>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1.4fr_0.8fr]">
        <section className={pumpCard + " p-5"}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Sales trend</h2>
            <p className="text-xs font-medium text-orange-500">{formatKes(data.monthSales)} · This month</p>
          </div>
          <Trend points={data.trend} max={maxTrend} />
        </section>
        <section className={pumpCard + " p-5"}>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Droplets className="h-4 w-4 text-orange-500" /> Tank stock
          </h2>
          {data.tanks.length === 0 ? (
            <p className="text-sm text-slate-400">Add tanks in settings.</p>
          ) : (
            <ul className="space-y-4">
              {data.tanks.map((tank) => {
                const pct = tank.capacity > 0 ? Math.min(100, (tank.stock / tank.capacity) * 100) : 0;
                return (
                  <li key={tank.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <p className="font-medium text-slate-800">
                        Tank {tank.number} ({tank.fuelName})
                      </p>
                      <p className="text-slate-500">
                        {tank.stock.toLocaleString("en-KE", { maximumFractionDigits: 0 })} /{" "}
                        {tank.capacity.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L{" "}
                        <span className="font-semibold text-slate-800">{pct.toFixed(1)}%</span>
                      </p>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-[#ff7a1a]" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <section className={pumpCard + " p-5"}>
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Recent sales</h2>
          {recent.length === 0 ? (
            <EmptyState icon={<Receipt className="h-8 w-8" />} title="No sales yet. Make your first sale." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((sale) => (
                <li key={sale.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-orange-50 text-orange-500">
                      <Fuel className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-slate-800">{sale.title}</p>
                      <p className="text-xs text-slate-400">{sale.detail}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-slate-900">{formatKes(sale.amount)}</p>
                    <span
                      className={
                        sale.method === "credit"
                          ? "rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700"
                          : "rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                      }
                    >
                      {sale.method === "credit" ? "Credit" : "Cash"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={pumpCard + " p-5"}>
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Top products</h2>
          {top.length === 0 ? (
            <EmptyState icon={<Fuel className="h-8 w-8" />} title="No products yet." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {top.map((product) => (
                <li key={product.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{product.name}</p>
                    <p className="text-xs text-slate-400">
                      {product.sellPrice != null ? `${formatKes(product.sellPrice)} / L` : "Price not set"}
                    </p>
                  </div>
                  <Link href={`${data.basePath}/products`} className="text-xs font-medium text-[#2f6fed]">
                    View
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Action({
  href,
  icon,
  tint,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  tint: string;
  label: string;
}) {
  return (
    <Link href={href} className={pumpCard + " flex items-center gap-3 px-4 py-4 hover:border-slate-300"}>
      <span className={`grid h-10 w-10 place-items-center rounded-xl ${tint}`}>{icon}</span>
      <span className="text-sm font-medium text-slate-800">{label}</span>
    </Link>
  );
}

function Trend({ points, max }: { points: { label: string; amount: number }[]; max: number }) {
  const w = 640;
  const h = 160;
  const coords = points.map((point, index) => {
    const x = 16 + (index * (w - 32)) / Math.max(points.length - 1, 1);
    const y = h - 28 - (point.amount / max) * (h - 48);
    return { ...point, x, y };
  });
  const d = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-40 w-full">
        <path d={d} fill="none" stroke="#fb923c" strokeWidth="2.5" strokeLinejoin="round" />
        {coords.map((c) => (
          <circle key={c.label} cx={c.x} cy={c.y} r="3" fill="#fff" stroke="#fb923c" strokeWidth="2" />
        ))}
      </svg>
      <div className="mt-1 grid" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
        {points.map((point) => (
          <p key={point.label} className="text-center text-[11px] text-slate-400">
            {point.label}
          </p>
        ))}
      </div>
    </div>
  );
}
