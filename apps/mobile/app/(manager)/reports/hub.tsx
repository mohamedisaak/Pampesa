import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { ReportPeriodPicker, type PeriodPreset } from "@/components/manager/report-period-picker";
import { ReportSubScreen } from "@/components/manager/report-sub-screen";
import { SharePdfButton } from "@/components/manager/share-pdf-button";
import { OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { useManager } from "@/context/manager-context";
import { formatKes, formatLitres } from "@/lib/format-money";
import { createClient } from "@/lib/supabase";
import { fetchOperationsReport, presetRange } from "@/lib/reports/fetch";
import { operationsReportHtml } from "@/lib/reports/pdf";
import type { OperationsReport } from "@/lib/reports/types";

function num(v: string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export default function ReportsHubScreen() {
  const { ops, bootstrap } = useManager();
  const orgId = bootstrap?.orgId;
  const station = ops?.station;

  const [preset, setPreset] = useState<PeriodPreset>("month");
  const [dateFrom, setDateFrom] = useState(presetRange("month").from);
  const [dateTo, setDateTo] = useState(presetRange("month").to);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<OperationsReport | null>(null);

  const applyPreset = useCallback((p: PeriodPreset) => {
    setPreset(p);
    if (p !== "custom") {
      const r = presetRange(p);
      setDateFrom(r.from);
      setDateTo(r.to);
    }
  }, []);

  const load = useCallback(async () => {
    if (!orgId || !station?.id) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const data = await fetchOperationsReport(supabase, orgId, station.id, dateFrom, dateTo);
      setReport(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load report");
      setReport(null);
    } finally {
      setBusy(false);
    }
  }, [orgId, station?.id, dateFrom, dateTo]);

  useEffect(() => {
    void load();
  }, [load]);

  const outstandings = report?.credit.top_balances ?? [];

  return (
    <ReportSubScreen
      title="Reports hub"
      subtitle={station ? `${station.name} (${station.station_code})` : undefined}
      headerRight={
        report && station ? (
          <SharePdfButton
            fileName={`operations-${station.station_code}`}
            buildHtml={() => operationsReportHtml(station.name, station.station_code, report)}
          />
        ) : null
      }
    >
      <ReportPeriodPicker
        preset={preset}
        dateFrom={dateFrom}
        dateTo={dateTo}
        busy={busy}
        onPreset={applyPreset}
        onFrom={setDateFrom}
        onTo={setDateTo}
        onRun={() => void load()}
      />
      {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}

      {report ? (
        <>
          <OpsCard>
            <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">Sales summary</Text>
            <OpsRow label="Locked shifts" value={String(report.sales.locked_shifts)} />
            <OpsRow label="Litres sold" value={formatLitres(num(report.sales.total_litres))} />
            <OpsRow label="Fuel sales" value={formatKes(num(report.sales.total_fuel_sales))} />
            <OpsRow label="M-Pesa fuel" value={formatKes(num(report.sales.mpesa_fuel))} />
            <OpsRow label="Credit on shifts" value={formatKes(num(report.sales.credit_sales))} />
            <OpsRow label="Cash variance total" value={formatKes(num(report.sales.cash_variance_total))} />
          </OpsCard>

          <OpsCard>
            <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">Shifts</Text>
            <Text className="text-sm text-slate-700">
              Balanced {report.outcomes.balanced} · Shortage {report.outcomes.shortage} · Surplus{" "}
              {report.outcomes.surplus} · Incomplete {report.outcomes.incomplete}
            </Text>
          </OpsCard>

          <OpsCard>
            <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">Credit outstandings</Text>
            <Text className="mb-2 text-lg font-bold text-slate-900">{formatKes(num(report.credit.receivables_total))}</Text>
            {outstandings.length === 0 ? (
              <Text className="text-sm text-slate-500">No balances.</Text>
            ) : (
              outstandings.map((c) => (
                <OpsRow key={c.customer_id} label={`${c.name} (${c.customer_number})`} value={formatKes(num(c.balance))} />
              ))
            )}
          </OpsCard>

          <OpsCard>
            <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">Expenses (paid)</Text>
            {report.expenses_by_category.length === 0 ? (
              <Text className="text-sm text-slate-500">No expenses in period.</Text>
            ) : (
              report.expenses_by_category.map((row, i) => (
                <OpsRow
                  key={`${row.category_id ?? i}`}
                  label={row.category_name}
                  value={formatKes(num(row.paid_amount))}
                  hint={`Approved ${formatKes(num(row.approved_amount))}`}
                />
              ))
            )}
          </OpsCard>

          <OpsCard>
            <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">Recent shift variances</Text>
            {report.cash_variances.length === 0 ? (
              <Text className="text-sm text-slate-500">None in period.</Text>
            ) : (
              report.cash_variances.slice(0, 15).map((r) => (
                <OpsRow
                  key={r.shift_id}
                  label={`${r.shift_number} · ${r.shift_date}`}
                  value={formatKes(num(r.cash_variance))}
                  hint={`${r.outcome} · sales ${formatKes(num(r.total_fuel_sales))}`}
                />
              ))
            )}
          </OpsCard>
        </>
      ) : !busy && !error ? (
        <Text className="text-sm text-slate-500">Choose a period and tap Update.</Text>
      ) : null}
    </ReportSubScreen>
  );
}