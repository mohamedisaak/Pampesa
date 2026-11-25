import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { FormModal } from "@/components/manager/form-modal";
import { ManagerInlineButton, OpsSectionTitle } from "@/components/manager/manager-ui";
import { ShiftReconciliationSummary } from "@/components/shift-reconciliation-summary";
import { formatShortDate } from "@/lib/format-money";
import { loadManagerShiftDetail, type ManagerShiftDetail } from "@/lib/shift-detail";
import { shiftStatusLabel } from "@/lib/station-ops-data";
import { createClient } from "@/lib/supabase";
import type { ManagerShiftRow } from "@/lib/station-ops-data";

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between border-b border-slate-100 py-2">
      <Text className="text-sm text-slate-500">{label}</Text>
      <Text className="max-w-[58%] text-right text-sm font-medium text-slate-900">{value}</Text>
    </View>
  );
}

type Props = {
  visible: boolean;
  shift: ManagerShiftRow | null;
  orgId: string | undefined;
  stationId: string | undefined;
  busy: boolean;
  canApprove: boolean;
  onClose: () => void;
  onApprove: () => Promise<void>;
};

export function ShiftDetailModal({
  visible,
  shift,
  orgId,
  stationId,
  busy,
  canApprove,
  onClose,
  onApprove,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detail, setDetail] = useState<ManagerShiftDetail | null>(null);

  const load = useCallback(async () => {
    if (!visible || !shift || !orgId || !stationId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const supabase = createClient();
      const data = await loadManagerShiftDetail(supabase, orgId, stationId, shift.id);
      if (!data) {
        setLoadError("Could not load this shift.");
        setDetail(null);
        return;
      }
      setDetail(data);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load shift");
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [visible, shift, orgId, stationId]);

  useEffect(() => {
    if (visible) {
      void load();
    } else {
      setDetail(null);
      setLoadError(null);
    }
  }, [visible, load]);

  const title = shift ? shift.shift_number : "Shift";

  return (
    <FormModal visible={visible} title={title} onClose={onClose}>
      {loading ? (
        <View className="items-center py-10">
          <ActivityIndicator color="#0B5FFF" />
          <Text className="mt-3 text-sm text-slate-500">Loading shift details…</Text>
        </View>
      ) : loadError ? (
        <Text className="text-sm text-red-600">{loadError}</Text>
      ) : detail ? (
        <View>
          <Text className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {shiftStatusLabel(detail.shift.status)}
          </Text>
          <Text className="mt-1 text-sm text-slate-600">{detail.employee_label}</Text>
          <Text className="text-xs text-slate-400">Started {formatShortDate(detail.shift.start_time)}</Text>

          <View className="mt-4">
            <OpsSectionTitle>Till</OpsSectionTitle>
            <DetailRow
              label="M-Pesa opening"
              value={detail.shift.opening_m_pesa_balance ? `${detail.shift.opening_m_pesa_balance} KES` : "—"}
            />
            <DetailRow
              label="M-Pesa closing"
              value={detail.shift.closing_m_pesa_balance ? `${detail.shift.closing_m_pesa_balance} KES` : "—"}
            />
            <DetailRow
              label="Cash counted"
              value={detail.shift.closing_cash_count ? `${detail.shift.closing_cash_count} KES` : "—"}
            />
          </View>

          {detail.nozzles.length > 0 ? (
            <View className="mt-4">
              <OpsSectionTitle>Pump readings</OpsSectionTitle>
              {detail.nozzles.map((n) => (
                <DetailRow
                  key={n.label + n.opening}
                  label={n.label}
                  value={`${n.opening} → ${n.closing ?? "—"}`}
                />
              ))}
            </View>
          ) : null}

          {detail.tillMovements.length > 0 ? (
            <View className="mt-4">
              <OpsSectionTitle>Till movements</OpsSectionTitle>
              {detail.tillMovements.map((m, idx) => (
                <DetailRow
                  key={`${m.kind}-${idx}`}
                  label={m.kind}
                  value={`${m.amount} KES${m.note ? ` · ${m.note}` : ""}`}
                />
              ))}
            </View>
          ) : null}

          {detail.creditSales.length > 0 ? (
            <View className="mt-4">
              <OpsSectionTitle>Credit sales</OpsSectionTitle>
              {detail.creditSales.map((c, idx) => (
                <DetailRow
                  key={`${c.customer}-${idx}`}
                  label={c.customer}
                  value={`${c.amount} KES · ${c.litres} L`}
                />
              ))}
            </View>
          ) : null}

          {detail.tankDips.length > 0 ? (
            <View className="mt-4">
              <OpsSectionTitle>Tank dips</OpsSectionTitle>
              {detail.tankDips.map((t) => (
                <DetailRow
                  key={t.label + t.opening}
                  label={t.label}
                  value={`${t.opening} L → ${t.closing ?? "—"} L`}
                />
              ))}
            </View>
          ) : null}

          <View className="mt-4">
            <OpsSectionTitle>Reconciliation</OpsSectionTitle>
            {detail.reconcile ? (
              <ShiftReconciliationSummary result={detail.reconcile} />
            ) : (
              <Text className="text-sm text-slate-500">
                No reconciliation yet — attendant must calculate before submit.
              </Text>
            )}
          </View>

          {canApprove && detail.shift.status === "submitted" ? (
            <View className="mt-5 flex-row flex-wrap gap-2 border-t border-slate-100 pt-4">
              <ManagerInlineButton
                label="Approve shift"
                disabled={busy || !detail.reconcile || detail.reconcile.outcome === "incomplete"}
                onPress={() => {
                  void onApprove().then(() => onClose());
                }}
              />
              {!detail.reconcile || detail.reconcile.outcome === "incomplete" ? (
                <Text className="w-full text-xs text-amber-700">
                  Resolve incomplete reconciliation before approval.
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </FormModal>
  );
}