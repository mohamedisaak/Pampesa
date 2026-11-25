import { Text, View } from "react-native";
import { ManagerScreen, OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { OpsEmptyState, OpsSectionTitle, StatTile, StatusPill } from "@/components/manager/manager-ui";
import { ShiftActions } from "@/components/manager/shift-actions";
import { useManager } from "@/context/manager-context";
import { formatKes, formatLitres } from "@/lib/format-money";
import { shiftStatusLabel } from "@/lib/station-ops-data";

export default function ManagerTodayScreen() {
  const { ops } = useManager();
  const daily = ops?.daily;
  const submitted = ops?.submittedShifts ?? [];

  return (
    <ManagerScreen title="Today" subtitle={ops ? `Sales for ${ops.today}` : undefined}>
      {daily ? (
        <View className="mb-1 flex-row flex-wrap gap-2">
          <StatTile label="Total sales" value={formatKes(daily.sales)} />
          <StatTile label="Cash" value={formatKes(daily.cash)} hint="Cash & M-Pesa" />
          <StatTile label="Credit" value={formatKes(daily.credit)} />
          <StatTile label="Litres" value={formatLitres(daily.litres)} />
          <StatTile label="Expenses" value={formatKes(daily.expenses)} />
          <StatTile
            label="Profit today"
            value={formatKes(daily.profit)}
            hint="Fuel margin − expenses"
          />
          <StatTile label="Fuel supplier debt" value={formatKes(daily.supplierDebt)} />
          <StatTile label="Customer credit" value={formatKes(daily.customerDebt)} />
          <StatTile label="Stock value" value={formatKes(daily.stockValue)} />
          <StatTile label="Deliveries" value={formatLitres(daily.purchases)} />
        </View>
      ) : null}

      <OpsCard>
        <OpsSectionTitle>Submitted reconciliation</OpsSectionTitle>
        {submitted.length === 0 ? (
          <OpsEmptyState
            icon="checkmark-circle-outline"
            title="Nothing to approve"
            hint="When attendants submit a close, it will appear here."
          />
        ) : (
          submitted.map((s) => {
            const rec = ops?.reconciliations.find((r) => r.shift_id === s.id);
            return (
              <View key={s.id} className="border-b border-slate-100 py-3 last:border-b-0">
                <View className="flex-row items-start justify-between gap-2">
                  <View className="min-w-0 flex-1">
                    <Text className="text-sm font-bold text-slate-900">{s.shift_number}</Text>
                    <Text className="mt-0.5 text-xs text-slate-500">{s.employee_label}</Text>
                  </View>
                  <StatusPill status={s.status} label={shiftStatusLabel(s.status)} />
                </View>
                {rec ? (
                  <Text className="mt-2 text-xs text-slate-600">
                    Sales {formatKes(rec.total_fuel_sales)}
                    {rec.cash_variance !== 0
                      ? ` · Variance ${formatKes(rec.cash_variance)}`
                      : " · Cash balanced"}
                  </Text>
                ) : (
                  <Text className="mt-2 text-xs text-amber-700">Reconciliation details loading…</Text>
                )}
                <ShiftActions shift={s} />
              </View>
            );
          })
        )}
      </OpsCard>

      {daily ? (
        <OpsCard>
          <OpsSectionTitle>Summary</OpsSectionTitle>
          <OpsRow label="Total sales" value={formatKes(daily.sales)} />
          <OpsRow label="Cash" value={formatKes(daily.cash)} />
          <OpsRow label="Credit" value={formatKes(daily.credit)} />
          <OpsRow label="Litres sold" value={formatLitres(daily.litres)} />
        </OpsCard>
      ) : null}
    </ManagerScreen>
  );
}