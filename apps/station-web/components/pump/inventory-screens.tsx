import Link from "next/link";
import { Droplets, Fuel, Gauge, Package, Plus, ShoppingCart } from "lucide-react";
import type { PumpSnapshot } from "@/lib/pump-station";
import { formatKes, formatLitres } from "@/lib/format-money";
import { BlueLink, EmptyState, GhostLink, OrangeLink, pumpCard, StatCard } from "@/components/pump/pump-ui";

export function TanksScreen({ data }: { data: PumpSnapshot }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Tanks</h1>
          <p className="text-sm text-slate-500">Tanks, fuel levels and nozzles</p>
        </div>
        <BlueLink href={`${data.basePath}/settings#tanks`}>
          <Plus className="h-4 w-4" /> Add tank
        </BlueLink>
      </div>
      {data.tanks.length === 0 ? (
        <section className={pumpCard}>
          <EmptyState icon={<Droplets className="h-10 w-10" />} title="No tanks yet" action={<BlueLink href={`${data.basePath}/settings#tanks`}>Add tank</BlueLink>} />
        </section>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {data.tanks.map((tank) => {
            const pct = tank.capacity > 0 ? Math.min(100, (tank.stock / tank.capacity) * 100) : 0;
            return (
              <article key={tank.id} className={pumpCard + " p-4"}>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-50 text-orange-500">
                      <Fuel className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-900">Tank {tank.number} ({tank.fuelName})</p>
                      <p className="text-xs text-slate-400">{tank.fuelName}</p>
                    </div>
                  </div>
                  <Link href={`${data.basePath}/settings#tanks`} className="text-xs font-medium text-[#2f6fed]">
                    Edit
                  </Link>
                </div>
                <div className="mt-4 flex items-end gap-4">
                  <div className="relative h-16 w-14 overflow-hidden rounded-lg bg-orange-50">
                    <div className="absolute inset-x-0 bottom-0 bg-[#ff7a1a]" style={{ height: `${pct}%` }} />
                    <span className="relative grid h-full place-items-center text-sm font-semibold text-slate-800">{pct.toFixed(1)}%</span>
                  </div>
                  <p className="pb-1 text-sm text-slate-500">
                    {tank.stock.toLocaleString("en-KE", { maximumFractionDigits: 2 })} / {tank.capacity.toLocaleString("en-KE", { maximumFractionDigits: 0 })} L
                  </p>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-[#ff7a1a]" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-400">NOZZLES</p>
                  <Link href={`${data.basePath}/settings#machines`} className="text-xs font-medium text-[#2f6fed]">
                    + Add nozzle
                  </Link>
                </div>
                <ul className="mt-2 divide-y divide-slate-100">
                  {tank.nozzles.length === 0 ? <li className="py-2 text-sm text-slate-400">No nozzles on this tank</li> : null}
                  {tank.nozzles.map((nozzle) => (
                    <li key={nozzle.id} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-slate-700">{nozzle.name}</span>
                      <span className="font-medium text-slate-900">{nozzle.reading != null ? nozzle.reading.toLocaleString("en-KE", { maximumFractionDigits: 2 }) : "—"}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MachinesScreen({ data }: { data: PumpSnapshot }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Machines</h1>
          <p className="text-sm text-slate-500">Dispenser machines and the nozzles on each</p>
        </div>
        <BlueLink href={`${data.basePath}/settings#machines`}>
          <Plus className="h-4 w-4" /> Add machine
        </BlueLink>
      </div>
      {data.machines.length === 0 ? (
        <section className={pumpCard}>
          <EmptyState icon={<Fuel className="h-10 w-10" />} title="No machines yet" />
        </section>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {data.machines.map((machine) => (
            <article key={machine.id} className={pumpCard + " p-4"}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-slate-900">{machine.name}</p>
                  <p className="text-xs text-slate-400">{machine.nozzleCount} nozzles</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-wide text-slate-400">NOZZLES</p>
                <Link href={`${data.basePath}/settings#machines`} className="text-xs font-medium text-[#2f6fed]">+ Add nozzle</Link>
              </div>
              <ul className="mt-2 space-y-2">
                {machine.nozzles.map((nozzle) => (
                  <li key={nozzle.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-orange-500" />
                      <div>
                        <p className="text-sm font-medium text-slate-800">{nozzle.name}</p>
                        <p className="text-xs text-slate-400">{nozzle.tankLabel}</p>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {nozzle.reading != null ? nozzle.reading.toLocaleString("en-KE", { maximumFractionDigits: 2 }) : "—"}
                    </p>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function NozzlesScreen({ data }: { data: PumpSnapshot }) {
  const litres = data.sales.reduce((sum, sale) => sum + (sale.litres ?? 0), 0);
  const amount = data.sales.reduce((sum, sale) => sum + sale.amount, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Nozzles</h1>
          <p className="text-sm text-slate-500">Dispenser nozzles and their meter readings</p>
        </div>
        <div className="flex gap-2">
          <OrangeLink href={`${data.basePath}/shifts`}>Nozzle Record</OrangeLink>
          <BlueLink href={`${data.basePath}/settings#machines`}>
            <Plus className="h-4 w-4" /> Add nozzle
          </BlueLink>
        </div>
      </div>
      <section className={pumpCard + " divide-y divide-slate-100"}>
        {data.nozzles.length === 0 ? (
          <EmptyState icon={<Gauge className="h-10 w-10" />} title="No nozzles yet" />
        ) : (
          data.nozzles.map((nozzle) => (
            <div key={nozzle.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-sky-50 text-[#2f6fed]">
                  <Gauge className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-800">{nozzle.name}</p>
                  <p className="text-xs text-slate-400">
                    {nozzle.tankLabel}
                    {nozzle.stock != null ? ` · In stock: ${formatLitres(nozzle.stock)}` : ""}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold tracking-wide text-slate-400">METER READING</p>
                <p className="text-sm font-semibold text-slate-900">
                  {nozzle.reading != null ? nozzle.reading.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
                </p>
              </div>
            </div>
          ))
        )}
      </section>
      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-800">Meter readings</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <StatCard icon={<Gauge className="h-4 w-4" />} iconClass="bg-orange-50 text-orange-500" value={formatLitres(litres)} label="Litres sold" hint={`${data.sales.length} readings`} />
          <StatCard icon={<Gauge className="h-4 w-4" />} iconClass="bg-slate-100 text-slate-500" value={formatLitres(0)} label="Returns" />
          <StatCard icon={<Gauge className="h-4 w-4" />} iconClass="bg-sky-50 text-[#2f6fed]" value={formatKes(amount || data.monthSales)} label="Total sales" />
        </div>
      </div>
    </div>
  );
}

export function ProductsScreen({ data }: { data: PumpSnapshot }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Products</h1>
          <p className="text-sm text-slate-500">Fuels and other items you sell</p>
        </div>
        <BlueLink href={`${data.basePath}/settings#prices`}>
          <Plus className="h-4 w-4" /> Add product
        </BlueLink>
      </div>
      <section className={pumpCard + " divide-y divide-slate-100"}>
        {data.products.length === 0 ? (
          <EmptyState icon={<Package className="h-10 w-10" />} title="No products yet" />
        ) : (
          data.products.map((product) => (
            <div key={product.id} className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-orange-50 text-orange-500">
                  <Fuel className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    {product.name} <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-600">Fuel</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    Litre{product.sellPrice != null ? ` · ${formatKes(product.sellPrice)}` : ""}
                  </p>
                </div>
              </div>
              <GhostLink href={`${data.basePath}/settings#prices`}>Edit price</GhostLink>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export function PurchasesScreen({ data }: { data: PumpSnapshot }) {
  const total = data.purchases.reduce((sum, row) => sum + row.amount, 0);
  const litres = data.purchases.reduce((sum, row) => sum + row.litres, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Purchases</h1>
          <p className="text-sm text-slate-500">Fuel and stock bought from suppliers</p>
        </div>
        <BlueLink href={`${data.basePath}/tanks`}>
          <Plus className="h-4 w-4" /> New purchase
        </BlueLink>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<ShoppingCart className="h-4 w-4" />} iconClass="bg-blue-50 text-[#2f6fed]" value={formatKes(total)} label="Total purchases" hint={`${data.purchases.length} records`} />
        <StatCard icon={<ShoppingCart className="h-4 w-4" />} iconClass="bg-emerald-50 text-emerald-600" value={formatKes(total)} label="Cash" />
        <StatCard icon={<ShoppingCart className="h-4 w-4" />} iconClass="bg-rose-50 text-rose-500" value={formatKes(0)} label="On credit" />
        <StatCard icon={<ShoppingCart className="h-4 w-4" />} iconClass="bg-slate-100 text-slate-600" value={formatLitres(litres)} label="Total quantity" />
      </div>
      <section className={pumpCard}>
        {data.purchases.length === 0 ? (
          <EmptyState
            icon={<ShoppingCart className="h-10 w-10" />}
            title="No purchases yet"
            action={<BlueLink href={`${data.basePath}/tanks`}>New purchase</BlueLink>}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.purchases.map((row) => (
              <li key={row.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-800">{row.tank}</p>
                  <p className="text-xs text-slate-400">
                    {row.date} · {formatLitres(row.litres)}
                    {row.reference ? ` · ${row.reference}` : ""}
                  </p>
                </div>
                <p className="text-sm font-semibold text-slate-900">{formatKes(row.amount)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
