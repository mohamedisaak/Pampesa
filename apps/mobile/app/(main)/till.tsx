import { Text, View } from "react-native";
import { useEffect, useMemo, useState } from "react";
import { moneySchema } from "@pampesa/validation";
import { MOVEMENT_KINDS, useAttendant } from "@/context/attendant-context";
import {
  AppHeader,
  AppScreen,
  Banner,
  Card,
  Chip,
  Field,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "@/components/ui/mobile-ui";
import { createClient } from "@/lib/supabase";

function hasClosingBalances(shift: {
  closing_m_pesa_balance?: string | null;
  closing_cash_count?: string | null;
}): boolean {
  return (
    shift.closing_m_pesa_balance != null &&
    shift.closing_m_pesa_balance !== "" &&
    shift.closing_cash_count != null &&
    shift.closing_cash_count !== ""
  );
}

export default function TillScreen() {
  const { orgId, shift, busy, error, run, workspace } = useAttendant();
  const [closingMpesa, setClosingMpesa] = useState("");
  const [cashCount, setCashCount] = useState("");
  const [editingClosing, setEditingClosing] = useState(true);
  const [movementKind, setMovementKind] = useState<(typeof MOVEMENT_KINDS)[number]["value"]>("withdrawal");
  const [movementAmount, setMovementAmount] = useState("");

  const closingSaved = useMemo(() => (shift ? hasClosingBalances(shift) : false), [shift]);

  useEffect(() => {
    if (!shift) return;
    if (closingSaved) {
      setEditingClosing(false);
      setClosingMpesa("");
      setCashCount("");
    } else {
      setEditingClosing(true);
    }
  }, [shift?.id, closingSaved]);

  if (!shift || !orgId) {
    return (
      <AppScreen>
        <AppHeader />
        <Banner message="Open a shift from Home first." />
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      <AppHeader />
      {error ? <Banner message={error} tone="error" /> : null}

      <Card>
        <SectionTitle title="Closing balances" subtitle="M-Pesa till and physical cash counted at end of shift." />
        {closingSaved && !editingClosing ? (
          <>
            <View className="mb-2 rounded-xl bg-slate-50 px-3 py-3">
              <Text className="text-xs font-medium uppercase text-slate-500">Closing M-Pesa</Text>
              <Text className="text-lg font-semibold text-slate-900">{shift.closing_m_pesa_balance} KES</Text>
            </View>
            <View className="mb-3 rounded-xl bg-slate-50 px-3 py-3">
              <Text className="text-xs font-medium uppercase text-slate-500">Cash counted</Text>
              <Text className="text-lg font-semibold text-slate-900">{shift.closing_cash_count} KES</Text>
            </View>
            <Text className="mb-3 text-xs text-emerald-600">Saved on this shift</Text>
            <SecondaryButton label="Change closing balances" disabled={busy} onPress={() => setEditingClosing(true)} />
          </>
        ) : (
          <>
            <Field
              label="Closing M-Pesa (KES)"
              keyboardType="decimal-pad"
              value={closingMpesa}
              onChangeText={setClosingMpesa}
            />
            <Field label="Cash counted (KES)" keyboardType="decimal-pad" value={cashCount} onChangeText={setCashCount} />
            <PrimaryButton
              label="Save balances"
              loading={busy}
              onPress={() =>
                void run(async () => {
                  const mpesa = moneySchema.safeParse(closingMpesa.trim());
                  const cash = moneySchema.safeParse(cashCount.trim());
                  if (!mpesa.success || !cash.success) throw new Error("Enter closing M-Pesa and cash counted");
                  const supabase = createClient();
                  const { error: rpcError } = await supabase.rpc("set_shift_closing_balances", {
                    p_organisation_id: orgId,
                    p_shift_id: shift.id,
                    p_closing_m_pesa_balance: Number(mpesa.data),
                    p_actual_cash_count: Number(cash.data),
                  });
                  if (rpcError) throw new Error(rpcError.message);
                  setClosingMpesa("");
                  setCashCount("");
                  setEditingClosing(false);
                })
              }
            />
            {closingSaved ? (
              <SecondaryButton
                label="Cancel"
                disabled={busy}
                onPress={() => {
                  setClosingMpesa("");
                  setCashCount("");
                  setEditingClosing(false);
                }}
              />
            ) : null}
          </>
        )}
      </Card>

      <Card>
        <SectionTitle title="Till movements" subtitle="Withdrawals, fees, and non-sales money in the till." />
        <View className="mb-3 flex-row flex-wrap gap-2">
          {MOVEMENT_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={movementKind === k.value} onPress={() => setMovementKind(k.value)} />
          ))}
        </View>
        <Field label="Amount (KES)" keyboardType="decimal-pad" value={movementAmount} onChangeText={setMovementAmount} />
        <SecondaryButton
          label="Add movement"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              const amount = moneySchema.safeParse(movementAmount.trim());
              if (!amount.success) throw new Error("Enter amount");
              const supabase = createClient();
              const { error: rpcError } = await supabase.rpc("record_till_movement", {
                p_organisation_id: orgId,
                p_shift_id: shift.id,
                p_kind: movementKind,
                p_amount: Number(amount.data),
              });
              if (rpcError) throw new Error(rpcError.message);
              setMovementAmount("");
            })
          }
        />
        <View className="mt-4 gap-2">
          {(workspace?.till_movements ?? []).map((m) => (
            <View key={m.id} className="flex-row justify-between rounded-lg bg-slate-50 px-3 py-2">
              <Text className="text-sm text-slate-700">{m.kind}</Text>
              <Text className="text-sm font-semibold text-slate-900">{m.amount} KES</Text>
            </View>
          ))}
          {(workspace?.till_movements ?? []).length === 0 ? (
            <Text className="text-sm text-slate-400">No movements recorded yet.</Text>
          ) : null}
        </View>
      </Card>
    </AppScreen>
  );
}