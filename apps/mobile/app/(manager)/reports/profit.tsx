import { useCallback, useEffect, useState } from "react";
import { Text } from "react-native";
import { ReportPeriodPicker, type PeriodPreset } from "@/components/manager/report-period-picker";
import { ReportSubScreen } from "@/components/manager/report-sub-screen";
import { SharePdfButton } from "@/components/manager/share-pdf-button";
import { OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { useManager } from "@/context/manager-context";
import { formatKes, formatLitres } from "@/lib/format-money";
import { createClient } from "@/lib/supabase";
import { fetchFuelProducts, fetchOperationsReport, presetRange } from "@/lib/reports/fetch";
import { profitFromOperationsReport, type PeriodProfitSummary } from "@/lib/reports/profit";
import { profitReportHtml } from "@/lib/reports/pdf";

export default function ReportsProfitScreen() {
  const { ops, bootstrap } = useManager();
  const orgId = bootstrap?.orgId;
  const station = ops?.station;

  const [preset, setPreset] = useState<PeriodPreset>("day");
  const [dateFrom, setDateFrom] = useState(presetRange("day").from);
  const [dateTo, setDateTo] = useState(presetRange("day").to);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profit, setProfit] = useState<PeriodProfitSummary | null>(null);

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
      const [report, products] = await Promise.all([
        fetchOperationsReport(supabase, orgId, station.id, dateFrom, dateTo),
        fetchFuelProducts(supabase, station.id),
      ]);
      setProfit(profitFromOperationsReport(report, products));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load profit");
      setProfit(null);
    } finally {
      setBusy(false);
    }
  }, [orgId, station?.id, dateFrom, dateTo]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ReportSubScreen
      title="Profit"
      subtitle={station ? `${station.name} (${station.station_code})` : undefined}
      headerRight={
        profit && station ? (
          <SharePdfButton
            fileName={`profit-${station.station_code}`}
            buildHtml={() => profitReportHtml(station.name, station.station_code, profit)}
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

      {profit ? (
        <OpsCard>
          <Text className="text-xs text-slate-500">
            {profit.dateFrom} → {profit.dateTo}
          </Text>
          <Text
            className={`mt-2 text-3xl font-bold ${profit.netProfit >= 0 ? "text-emerald-600" : "text-rose-600"}`}
          >
            {formatKes(profit.netProfit)}
          </Text>
          <Text className="mb-2 text-sm font-medium text-slate-700">Net profit</Text>
          <OpsRow label="Gross fuel margin" value={formatKes(profit.grossFuelProfit)} />
          <OpsRow label="Operating expenses" value={`− ${formatKes(profit.operatingExpenses)}`} />
          <OpsRow label="Fuel sales" value={formatKes(profit.salesKes)} />
          <OpsRow label="Litres sold" value={formatLitres(profit.litres)} />
          <OpsRow label="M-Pesa fuel" value={formatKes(profit.mpesaFuel)} />
          <OpsRow label="Credit on shifts" value={formatKes(profit.creditSales)} />
          <Text className="mt-3 text-xs text-slate-500">From locked shifts; set buy/sell prices under Products on web.</Text>
        </OpsCard>
      ) : !busy && !error ? (
        <Text className="text-sm text-slate-500">Choose a period and tap Update.</Text>
      ) : null}
    </ReportSubScreen>
  );
}