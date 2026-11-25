"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ReportsPanel, type OperationsReport } from "@/components/reports/reports-panel";
import { profitFromOperationsReport } from "@/lib/station-report-profit";
import type { PricedFuelProduct } from "@/lib/station-profit";
import { formatKes, formatLitres } from "@/lib/format-money";
import { pumpCard } from "@/components/pump/pump-ui";
import { createClient } from "@/lib/supabase/client";

export type OutstandingCustomer = {
  id: string;
  customer_number: string;
  name: string;
  phone: string | null;
  payment_terms: string | null;
  credit_status: string;
  balance: number;
};

type Props = {
  orgId: string;
  stationId: string;
  stationName: string;
  stationCode: string;
  orgName: string;
  reportReady: boolean;
  initialReport: OperationsReport | null;
  outstandings: OutstandingCustomer[];
  statementCustomers: OutstandingCustomer[];
  fuelProducts: PricedFuelProduct[];
  statementBasePath: string;
};

type TabId = "sales" | "profit" | "outstandings" | "statements" | "operations";

function presetRange(kind: "week" | "month") {
  const to = new Date();
  const from = new Date();
  if (kind === "week") from.setDate(from.getDate() - 6);
  else from.setDate(from.getDate() - 29);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export function StationReportsHub({
  orgId,
  stationId,
  stationName,
  stationCode,
  orgName,
  reportReady,
  initialReport,
  outstandings,
  statementCustomers,
  fuelProducts,
  statementBasePath,
}: Props) {
  const [tab, setTab] = useState<TabId>("outstandings");
  const week = useMemo(() => presetRange("week"), []);
  const month = useMemo(() => presetRange("month"), []);
  const [period, setPeriod] = useState<"week" | "month">("month");
  const [dateFrom, setDateFrom] = useState(month.from);
  const [dateTo, setDateTo] = useState(month.to);
  const [periodReport, setPeriodReport] = useState<OperationsReport | null>(initialReport);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (kind: "week" | "month") => {
    const p = kind === "week" ? week : month;
    setPeriod(kind);
    setDateFrom(p.from);
    setDateTo(p.to);
  };

  const loadPeriod = useCallback(async () => {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc("org_operations_report", {
      p_organisation_id: orgId,
      p_date_from: dateFrom,
      p_date_to: dateTo,
      p_station_id: stationId,
      p_intent: "view",
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setPeriodReport(data as OperationsReport);
  }, [orgId, stationId, dateFrom, dateTo]);

  useEffect(() => {
    if (tab !== "sales" && tab !== "profit") return;
    void loadPeriod();
  }, [tab, dateFrom, dateTo, loadPeriod]);

  const profit =
    periodReport && reportReady ? profitFromOperationsReport(periodReport, fuelProducts) : null;
  const totalOutstanding = outstandings.reduce((s, c) => s + c.balance, 0);

  const tabs: { id: TabId; label: string }[] = [
    { id: "outstandings", label: "Outstandings" },
    { id: "sales", label: "Sales" },
    { id: "profit", label: "Profit / loss" },
    { id: "statements", label: "Statements" },
    { id: "operations", label: "Shift detail" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Reports</h1>
        <p className="text-sm text-slate-500">
          {stationName} ({stationCode}) — customer balances, sales, profit, and printable statements.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === t.id ? "bg-[#2f6fed] text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "outstandings" && (
        <section className={pumpCard + " overflow-hidden p-4"}>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500">All customers with a balance</p>
              <p className="text-xl font-bold text-slate-900">{formatKes(totalOutstanding)}</p>
            </div>
            <p className="text-sm text-slate-600">{outstandings.length} account(s)</p>
          </div>
          {outstandings.length === 0 ? (
            <p className="text-sm text-slate-500">No outstanding balances.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr className="border-b">
                  <th className="py-2 font-medium">Customer</th>
                  <th className="py-2 font-medium">Terms</th>
                  <th className="py-2 text-right font-medium">Balance</th>
                  <th className="py-2 text-right font-medium">Statement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outstandings.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2">
                      <p className="font-medium text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">{c.customer_number}</p>
                    </td>
                    <td className="py-2 text-slate-600">{c.payment_terms ?? "—"}</td>
                    <td className="py-2 text-right font-semibold text-slate-900">{formatKes(c.balance)}</td>
                    <td className="py-2 text-right">
                      <Link
                        href={`${statementBasePath}/${c.id}`}
                        className="text-xs font-medium text-[#2f6fed] hover:underline"
                      >
                        PDF / print
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {(tab === "sales" || tab === "profit") && (
        <div className="space-y-4">
          <PeriodPicker
            period={period}
            dateFrom={dateFrom}
            dateTo={dateTo}
            busy={busy}
            onPreset={applyPreset}
            onFrom={setDateFrom}
            onTo={setDateTo}
            onRun={() => void loadPeriod()}
          />
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          {tab === "sales" && profit && (
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MiniCard label={`Sales (${period === "week" ? "7 days" : "30 days"})`} value={formatKes(profit.salesKes)} />
              <MiniCard label="Litres sold" value={formatLitres(profit.litres)} />
              <MiniCard label="Credit on shifts" value={formatKes(Number(periodReport?.sales.credit_sales ?? 0))} />
              <MiniCard label="M-Pesa fuel" value={formatKes(Number(periodReport?.sales.mpesa_fuel ?? 0))} />
            </section>
          )}
          {tab === "profit" && profit && (
            <section className={pumpCard + " p-4"}>
              <p className="text-xs uppercase tracking-wide text-slate-500">
                {profit.dateFrom} → {profit.dateTo}
              </p>
              <p className={`mt-2 text-3xl font-bold ${profit.netProfit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                {formatKes(profit.netProfit)}
              </p>
              <div className="mt-3 space-y-1 text-sm text-slate-700">
                <Line label="Fuel margin (sell − buy × litres)" value={formatKes(profit.grossFuelProfit)} />
                <Line label="Operating expenses" value={`− ${formatKes(profit.operatingExpenses)}`} />
                <Line label="Fuel sales (reference)" value={formatKes(profit.salesKes)} muted />
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Based on locked shifts in the period. Set buy/sell prices under Products.
              </p>
            </section>
          )}
          {!profit && reportReady && (
            <p className="text-sm text-slate-500">Choose dates and tap Update to load figures.</p>
          )}
        </div>
      )}

      {tab === "statements" && (
        <section className={pumpCard + " p-4"}>
          <p className="mb-3 text-sm text-slate-600">
            Open a printable statement for any customer — use <strong>Download / print PDF</strong> in the browser, or
            email a reminder when payment is due.
          </p>
          <ul className="divide-y divide-slate-100 text-sm">
            {statementCustomers.length === 0 ? (
              <li className="py-4 text-slate-500">No customers yet — add them under Customers.</li>
            ) : null}
            {statementCustomers.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium text-slate-900">{c.name}</p>
                  <p className="text-xs text-slate-500">
                    {formatKes(c.balance)} balance
                    {c.payment_terms ? ` · ${c.payment_terms}` : ""}
                    {c.balance > 0 ? " · payment due" : ""}
                  </p>
                </div>
                <Link
                  href={`${statementBasePath}/${c.id}`}
                  className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  Statement PDF
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-slate-500">
            All customers:{" "}
            <Link href={`/dashboard/org/${orgId}/stations/${stationId}/credit`} className="text-[#2f6fed] hover:underline">
              Customers
            </Link>
          </p>
        </section>
      )}

      {tab === "operations" && (
        <ReportsPanel
          orgId={orgId}
          stations={[{ id: stationId, name: stationName, station_code: stationCode }]}
          initialReport={initialReport}
          reportReady={reportReady}
          initialStationId={stationId}
          lockStation
        />
      )}
    </div>
  );
}

function PeriodPicker({
  period,
  dateFrom,
  dateTo,
  busy,
  onPreset,
  onFrom,
  onTo,
  onRun,
}: {
  period: "week" | "month";
  dateFrom: string;
  dateTo: string;
  busy: boolean;
  onPreset: (k: "week" | "month") => void;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  onRun: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Button type="button" variant={period === "week" ? "default" : "outline"} size="default" onClick={() => onPreset("week")}>
        This week
      </Button>
      <Button type="button" variant={period === "month" ? "default" : "outline"} size="default" onClick={() => onPreset("month")}>
        This month
      </Button>
      <Input type="date" value={dateFrom} onChange={(e) => onFrom(e.target.value)} className="w-auto" />
      <Input type="date" value={dateTo} onChange={(e) => onTo(e.target.value)} className="w-auto" />
      <Button type="button" className="bg-brand text-white" disabled={busy} onClick={onRun}>
        Update
      </Button>
    </div>
  );
}

function MiniCard({ label, value }: { label: string; value: string }) {
  return (
    <div className={pumpCard + " p-3"}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function Line({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${muted ? "text-slate-500" : ""}`}>
      <span>{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
