"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export type StationOption = { id: string; name: string; station_code: string };

export type OperationsReport = {
  date_from: string;
  date_to: string;
  station_id: string | null;
  sales: {
    locked_shifts: number;
    total_litres: string;
    total_fuel_sales: string;
    mpesa_fuel: string;
    credit_sales: string;
    cash_variance_total: string;
  };
  outcomes: {
    balanced: number;
    shortage: number;
    surplus: number;
    incomplete: number;
  };
  by_station: Array<{
    station_id: string;
    station_name: string;
    station_code: string;
    locked_shifts: number;
    total_litres: string;
    total_fuel_sales: string;
    cash_variance_total: string;
  }>;
  expenses_by_category: Array<{
    category_id: string | null;
    category_name: string;
    pending_amount: string;
    approved_amount: string;
    paid_amount: string;
  }>;
  credit: {
    receivables_total: string;
    top_balances: Array<{
      customer_id: string;
      customer_number: string;
      name: string;
      balance: string;
    }>;
  };
  inventory: { delivery_litres: string };
  cash_variances: Array<{
    shift_id: string;
    shift_number: string;
    station_name: string;
    shift_date: string;
    outcome: string;
    cash_variance: string;
    total_fuel_sales: string;
  }>;
};

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

function reportToCsv(report: OperationsReport): string {
  const lines: string[] = [
    `Period,${report.date_from},${report.date_to}`,
    "",
    "Sales summary",
    "Locked shifts,Total litres,Total fuel sales KES,M-Pesa fuel KES,Credit sales KES,Cash variance total KES",
    [
      report.sales.locked_shifts,
      report.sales.total_litres,
      report.sales.total_fuel_sales,
      report.sales.mpesa_fuel,
      report.sales.credit_sales,
      report.sales.cash_variance_total,
    ].join(","),
    "",
    "By station",
    "Station,Code,Locked shifts,Litres,Sales KES,Cash variance KES",
    ...report.by_station.map((row) =>
      [
        csvEscape(row.station_name),
        row.station_code,
        row.locked_shifts,
        row.total_litres,
        row.total_fuel_sales,
        row.cash_variance_total,
      ].join(",")
    ),
    "",
    "Credit receivables total," + report.credit.receivables_total,
    "Delivery litres," + report.inventory.delivery_litres,
  ];
  return lines.join("\n");
}

function csvEscape(value: string) {
  if (value.includes(",") || value.includes('"')) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function ReportsPanel({
  orgId,
  stations,
  initialReport,
  reportReady,
  initialStationId = "",
  lockStation = false,
}: {
  orgId: string;
  stations: StationOption[];
  initialReport: OperationsReport | null;
  reportReady: boolean;
  /** Pre-select a station (station reports page). */
  initialStationId?: string;
  /** Hide station picker — always filter to initialStationId. */
  lockStation?: boolean;
}) {
  const defaults = defaultRange();
  const [dateFrom, setDateFrom] = useState(defaults.from);
  const [dateTo, setDateTo] = useState(defaults.to);
  const [stationId, setStationId] = useState(initialStationId);
  const [report, setReport] = useState<OperationsReport | null>(initialReport);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exportDenied, setExportDenied] = useState(false);

  const load = useCallback(
    async (intent: "view" | "export") => {
      setBusy(true);
      setError(null);
      setExportDenied(false);
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("org_operations_report", {
        p_organisation_id: orgId,
        p_date_from: dateFrom,
        p_date_to: dateTo,
        p_station_id: stationId || undefined,
        p_intent: intent,
      });
      setBusy(false);
      if (rpcError) {
        if (intent === "export" && rpcError.message.includes("export")) {
          setExportDenied(true);
          return null;
        }
        setError(rpcError.message);
        return null;
      }
      const next = data as OperationsReport;
      setReport(next);
      return next;
    },
    [orgId, dateFrom, dateTo, stationId]
  );

  useEffect(() => {
    if (reportReady && !initialReport) {
      void load("view");
    }
  }, [reportReady, initialReport, load]);

  if (!reportReady) {
    return (
      <p className="text-sm text-gray-600">
        Apply the Phase 8 migration (<code className="text-xs">supabase db push --remote</code>) to load reports.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-600">{error}</p>}
      {exportDenied && (
        <p className="text-sm text-amber-800">Export needs the reports.export permission (owners have it by default).</p>
      )}

      <div
        className={
          lockStation
            ? "grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]"
            : "grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]"
        }
      >
        <div>
          <label className="text-xs text-gray-500">From</label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-gray-500">To</label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        {!lockStation && (
        <div>
          <label className="text-xs text-gray-500">Station</label>
          <select
            className="h-10 w-full rounded-md border px-2 text-sm"
            value={stationId}
            onChange={(e) => setStationId(e.target.value)}
          >
            <option value="">All stations</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        )}
        <Button
          type="button"
          className="mt-5 bg-brand text-white"
          disabled={busy}
          onClick={() => void load("view")}
        >
          Refresh
        </Button>
        <Button
          type="button"
          variant="outline"
          className="mt-5"
          disabled={busy}
          onClick={async () => {
            const data = await load("export");
            if (!data) return;
            const blob = new Blob([reportToCsv(data)], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `pampesa-report-${data.date_from}-${data.date_to}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Export CSV
        </Button>
      </div>

      {report && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <MetricCard label="Fuel sales (locked shifts)" value={`${report.sales.total_fuel_sales} KES`} />
            <MetricCard label="Litres sold" value={report.sales.total_litres} />
            <MetricCard label="M-Pesa fuel" value={`${report.sales.mpesa_fuel} KES`} />
            <MetricCard label="Credit on shifts" value={`${report.sales.credit_sales} KES`} />
            <MetricCard label="Net cash variance" value={`${report.sales.cash_variance_total} KES`} />
            <MetricCard label="Credit receivable (now)" value={`${report.credit.receivables_total} KES`} />
            <MetricCard label="Deliveries (litres)" value={report.inventory.delivery_litres} />
            <MetricCard
              label="Shift outcomes"
              value={`${report.outcomes.balanced} balanced · ${report.outcomes.shortage} short · ${report.outcomes.surplus} over`}
            />
          </section>

          {report.by_station.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">By station</h2>
              <table className="mt-2 w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-gray-500">
                    <th className="py-1">Station</th>
                    <th>Shifts</th>
                    <th>Litres</th>
                    <th>Sales KES</th>
                    <th>Cash var. KES</th>
                  </tr>
                </thead>
                <tbody>
                  {report.by_station.map((row) => (
                    <tr key={row.station_id} className="border-b">
                      <td className="py-1">
                        {row.station_name} ({row.station_code})
                      </td>
                      <td>{row.locked_shifts}</td>
                      <td>{row.total_litres}</td>
                      <td>{row.total_fuel_sales}</td>
                      <td>{row.cash_variance_total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {report.expenses_by_category.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">Expenses in period</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {report.expenses_by_category.map((row, index) => (
                  <li key={row.category_id ?? `uncat-${index}`}>
                    {row.category_name}: paid {row.paid_amount} KES · pending {row.pending_amount} KES · approved{" "}
                    {row.approved_amount} KES
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.credit.top_balances.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">Top credit balances</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {report.credit.top_balances.map((c) => (
                  <li key={c.customer_id}>
                    {c.name} ({c.customer_number}): {c.balance} KES
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.cash_variances.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">Cash shortages & surpluses</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {report.cash_variances.map((row) => (
                  <li key={row.shift_id}>
                    {row.shift_date} · {row.station_name} · {row.shift_number} · {row.outcome}{" "}
                    {row.cash_variance} KES (sales {row.total_fuel_sales} KES)
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.sales.locked_shifts === 0 && (
            <p className="text-sm text-gray-600">
              No <strong>locked</strong> shifts in this period — sales totals come from locked shifts only.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}

export function OrgReportSummary({ report }: { report: OperationsReport }) {
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
      <div>
        <dt className="text-gray-500">Last 7 days sales</dt>
        <dd className="font-medium">{report.sales.total_fuel_sales} KES</dd>
      </div>
      <div>
        <dt className="text-gray-500">Litres</dt>
        <dd className="font-medium">{report.sales.total_litres}</dd>
      </div>
      <div>
        <dt className="text-gray-500">Credit due</dt>
        <dd className="font-medium">{report.credit.receivables_total} KES</dd>
      </div>
      <div>
        <dt className="text-gray-500">Locked shifts</dt>
        <dd className="font-medium">{report.sales.locked_shifts}</dd>
      </div>
    </dl>
  );
}