import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ReportSubScreen } from "@/components/manager/report-sub-screen";
import { OpsCard } from "@/components/manager/manager-screen";
import { useManager } from "@/context/manager-context";
import { formatKes } from "@/lib/format-money";
import { createClient } from "@/lib/supabase";
import { fetchStatementCustomers } from "@/lib/reports/fetch";
import type { StatementCustomer } from "@/lib/reports/types";

export default function StatementsListScreen() {
  const router = useRouter();
  const { bootstrap } = useManager();
  const orgId = bootstrap?.orgId;
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<StatementCustomer[]>([]);

  const load = useCallback(async () => {
    if (!orgId) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const rows = await fetchStatementCustomers(supabase, orgId);
      setCustomers(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load customers");
    } finally {
      setBusy(false);
    }
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const withBalance = customers.filter((c) => c.balance > 0);

  return (
    <ReportSubScreen title="Customer statements" subtitle="Tap a customer to view and share PDF">
      {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}
      {busy ? <Text className="text-sm text-slate-500">Loading…</Text> : null}

      <OpsCard>
        <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">Outstanding</Text>
        <Text className="mb-3 text-lg font-bold text-slate-900">
          {formatKes(withBalance.reduce((s, c) => s + c.balance, 0))}
        </Text>
        {withBalance.length === 0 ? (
          <Text className="text-sm text-slate-500">No outstanding balances.</Text>
        ) : (
          withBalance.map((c, i) => (
            <Pressable
              key={c.id}
              onPress={() => router.push(`/(manager)/reports/statements/${c.id}` as never)}
              className={`py-3 ${i < withBalance.length - 1 ? "border-b border-slate-100" : ""}`}
            >
              <View className="flex-row items-center justify-between">
                <View className="min-w-0 flex-1 pr-2">
                  <Text className="text-base font-semibold text-slate-900">{c.name}</Text>
                  <Text className="text-xs text-slate-500">{c.customer_number}</Text>
                </View>
                <Text className="font-bold text-slate-900">{formatKes(c.balance)}</Text>
              </View>
            </Pressable>
          ))
        )}
      </OpsCard>

      <OpsCard>
        <Text className="mb-2 text-xs font-semibold uppercase text-slate-500">All customers</Text>
        {customers.length === 0 ? (
          <Text className="text-sm text-slate-500">No customers yet.</Text>
        ) : (
          customers.map((c, i) => (
            <Pressable
              key={c.id}
              onPress={() => router.push(`/(manager)/reports/statements/${c.id}` as never)}
              className={`py-3 ${i < customers.length - 1 ? "border-b border-slate-100" : ""}`}
            >
              <View className="flex-row items-center justify-between">
                <View className="min-w-0 flex-1 pr-2">
                  <Text className="text-base font-medium text-slate-900">{c.name}</Text>
                  <Text className="text-xs text-slate-500">{c.customer_number}</Text>
                </View>
                <Text className="text-slate-800">{formatKes(c.balance)}</Text>
              </View>
            </Pressable>
          ))
        )}
      </OpsCard>
    </ReportSubScreen>
  );
}