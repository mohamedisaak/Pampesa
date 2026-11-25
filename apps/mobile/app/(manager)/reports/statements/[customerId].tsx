import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ReportSubScreen } from "@/components/manager/report-sub-screen";
import { SharePdfButton } from "@/components/manager/share-pdf-button";
import { OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { useManager } from "@/context/manager-context";
import { formatKes } from "@/lib/format-money";
import { createClient } from "@/lib/supabase";
import { fetchCustomerStatement } from "@/lib/reports/fetch";
import { customerStatementHtml } from "@/lib/reports/pdf";
import type { CustomerStatementData } from "@/lib/reports/types";

function formatEntryType(t: string) {
  return t.replaceAll("_", " ");
}

export default function CustomerStatementScreen() {
  const { customerId } = useLocalSearchParams<{ customerId: string }>();
  const { ops, bootstrap } = useManager();
  const orgId = bootstrap?.orgId;
  const stationId = ops?.station.id;

  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CustomerStatementData | null>(null);

  const load = useCallback(async () => {
    if (!orgId || !stationId || !customerId) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const statement = await fetchCustomerStatement(supabase, orgId, stationId, customerId);
      setData(statement);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load statement");
      setData(null);
    } finally {
      setBusy(false);
    }
  }, [orgId, stationId, customerId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ReportSubScreen
      title={data?.customerName ?? "Statement"}
      subtitle={data ? `No. ${data.customerNumber}` : undefined}
      headerRight={
        data ? (
          <SharePdfButton
            label="Share PDF"
            fileName={`statement-${data.customerNumber}`}
            buildHtml={() => customerStatementHtml(data)}
          />
        ) : null
      }
    >
      {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}
      {busy ? <Text className="text-sm text-slate-500">Loading…</Text> : null}

      {data ? (
        <>
          <OpsCard>
            <Text className="text-xs text-slate-500">{data.statementDate}</Text>
            <Text className="mt-2 text-2xl font-bold text-slate-900">{formatKes(Number(data.balance))}</Text>
            <Text className="text-sm text-slate-600">Balance due</Text>
            <OpsRow label="Credit limit" value={formatKes(Number(data.creditLimit))} />
            <OpsRow label="Status" value={data.creditStatus} />
            {data.paymentTerms ? <OpsRow label="Terms" value={data.paymentTerms} /> : null}
            {data.phone ? <OpsRow label="Phone" value={data.phone} /> : null}
            <OpsRow label="Station" value={`${data.stationName} (${data.stationCode})`} />
          </OpsCard>

          <OpsCard>
            <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">Activity</Text>
            {data.ledger.length === 0 ? (
              <Text className="text-sm text-slate-500">No ledger entries.</Text>
            ) : (
              data.ledger.map((row) => (
                <View key={row.id} className="border-b border-slate-100 py-2 last:border-b-0">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-medium text-slate-800">{formatEntryType(row.entry_type)}</Text>
                    <Text className="text-sm font-bold text-slate-900">{formatKes(Number(row.amount))}</Text>
                  </View>
                  <Text className="text-xs text-slate-500">{row.created_at.slice(0, 10)}</Text>
                </View>
              ))
            )}
          </OpsCard>
        </>
      ) : null}
    </ReportSubScreen>
  );
}