import { Text, View } from "react-native";
import {
  RECONCILE_FLAG_LABELS,
  reconcileOutcomeHeadline,
  type ShiftReconcileResult,
} from "@/lib/reconcile-result";

function SummaryRow({ label, value, emphasize }: { label: string; value: string; emphasize?: "bad" | "good" | "neutral" }) {
  const valueClass =
    emphasize === "bad"
      ? "text-red-600"
      : emphasize === "good"
        ? "text-emerald-600"
        : "text-slate-900";
  return (
    <View className="flex-row justify-between border-b border-slate-100 py-2.5">
      <Text className="text-sm text-slate-500">{label}</Text>
      <Text className={`text-sm font-semibold tabular-nums ${valueClass}`}>{value}</Text>
    </View>
  );
}

export function ShiftReconciliationSummary({ result }: { result: ShiftReconcileResult }) {
  const varianceNum = result.cash_variance != null ? Number(result.cash_variance) : null;
  const varianceEmphasis: "bad" | "good" | "neutral" | undefined =
    varianceNum != null && varianceNum < 0
      ? "bad"
      : varianceNum != null && varianceNum > 0
        ? "good"
        : result.outcome === "balanced"
          ? "neutral"
          : undefined;

  const outcomeClass =
    result.outcome === "shortage"
      ? "text-red-700"
      : result.outcome === "surplus"
        ? "text-emerald-700"
        : result.outcome === "balanced"
          ? "text-brand"
          : "text-amber-700";

  return (
    <View>
      <Text className={`text-base font-semibold ${outcomeClass}`}>{reconcileOutcomeHeadline(result)}</Text>
      <View className="mt-3">
        <SummaryRow label="Fuel sales" value={`${result.total_fuel_sales ?? "—"} KES`} />
        <SummaryRow label="Litres sold" value={`${result.total_litres ?? "—"} L`} />
        <SummaryRow label="M-Pesa collections" value={`${result.mpesa_fuel_collections ?? "—"} KES`} />
        <SummaryRow label="Credit sales" value={`${result.credit_sales} KES`} />
        <SummaryRow label="Other non-cash" value={`${result.other_non_cash} KES`} />
        <SummaryRow label="Banking / withdrawals" value={`${result.withdrawals_total} KES`} />
        <SummaryRow label="M-Pesa fees" value={`${result.fees_total} KES`} />
        <SummaryRow label="Debt payments (M-Pesa)" value={`${result.debt_payments_total} KES`} />
        <SummaryRow label="Cash expected" value={`${result.expected_cash ?? "—"} KES`} />
        <SummaryRow label="Cash you counted" value={`${result.actual_cash_count ?? "—"} KES`} />
        <SummaryRow
          label="Cash variance"
          value={`${result.cash_variance ?? "—"} KES`}
          emphasize={varianceEmphasis}
        />
      </View>

      {result.tank_checks.length > 0 ? (
        <View className="mt-4 rounded-xl bg-slate-50 p-3">
          <Text className="mb-2 text-sm font-semibold text-slate-800">Tank checks</Text>
          {result.tank_checks.map((t) => (
            <Text key={t.tank_id} className="mb-1 text-xs text-slate-600">
              Tank {t.tank_number}: expected {t.expected_closing} L
              {t.closing_dip != null ? ` · dip ${t.closing_dip} L` : ""}
              {t.variance_litres != null ? ` · variance ${t.variance_litres} L` : ""}
            </Text>
          ))}
        </View>
      ) : null}

      {result.flags.length > 0 ? (
        <View className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <Text className="mb-2 text-sm font-semibold text-amber-900">Still needed</Text>
          {result.flags.map((flag) => (
            <Text key={flag} className="mb-1 text-xs text-amber-800">
              • {RECONCILE_FLAG_LABELS[flag] ?? flag}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}