import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SearchablePicker, type PickerOption } from "@/components/searchable-picker";
import { Field, PrimaryButton } from "@/components/ui/mobile-ui";
import { OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { OpsSectionTitle } from "@/components/manager/manager-ui";
import { formatKes } from "@/lib/format-money";
import { createClient } from "@/lib/supabase";

export type MoneyLocationRow = {
  id: string;
  kind: "cash" | "mpesa_till" | "bank" | string;
  label: string;
  till_number: string | null;
  bank_name: string | null;
  balance_kes: string | number;
  auto_settles_to_bank: boolean;
  auto_settle_bank_location_id: string | null;
};

type Props = {
  orgId: string;
  stationId: string;
  busy: boolean;
  runAction: (action: () => Promise<void>) => Promise<void>;
  refreshToken?: number;
};

function kindLabel(kind: string) {
  if (kind === "cash") return "Cash";
  if (kind === "mpesa_till") return "M-Pesa till";
  if (kind === "bank") return "Bank";
  return kind;
}

export function MoneyMovementSection({ orgId, stationId, busy, runAction, refreshToken }: Props) {
  const [locations, setLocations] = useState<MoneyLocationRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [overrideAutoSettle, setOverrideAutoSettle] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("station_money_locations")
      .select(
        "id, kind, label, till_number, bank_name, balance_kes, auto_settles_to_bank, auto_settle_bank_location_id"
      )
      .eq("station_id", stationId)
      .eq("active", true)
      .order("kind");

    if (error) {
      const msg = error.message ?? "Could not load money locations";
      if (error.code === "PGRST205" || msg.toLowerCase().includes("does not exist")) {
        setLoadError("Run the latest database migration (station money locations) on Supabase.");
      } else {
        setLoadError(msg);
      }
      setLocations([]);
      return;
    }
    setLocations((data ?? []) as MoneyLocationRow[]);
  }, [stationId]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const locationOptions: PickerOption[] = useMemo(
    () =>
      locations.map((l) => {
        const balance = formatKes(Number(l.balance_kes));
        const extras = [kindLabel(l.kind), balance];
        if (l.till_number) extras.unshift(`Till ${l.till_number}`);
        return {
          id: l.id,
          title: l.label,
          subtitle: extras.join(" · "),
          searchText: `${l.label} ${l.till_number ?? ""} ${l.bank_name ?? ""}`,
        };
      }),
    [locations]
  );

  const toOptions = useMemo(() => locationOptions.filter((o) => o.id !== fromId), [locationOptions, fromId]);

  const fromLocation = locations.find((l) => l.id === fromId);
  const toLocation = locations.find((l) => l.id === toId);
  const showAutoSettleOverride =
    fromLocation?.kind === "mpesa_till" &&
    fromLocation.auto_settles_to_bank &&
    toLocation &&
    (toLocation.kind === "bank" || toLocation.id === fromLocation.auto_settle_bank_location_id);

  async function submitTransfer() {
    const amt = Number(amount);
    if (!fromId || !toId || !amt || amt <= 0) return;

    await runAction(async () => {
      const supabase = createClient();
      const { error } = await supabase.rpc("record_money_location_transfer", {
        p_organisation_id: orgId,
        p_station_id: stationId,
        p_from_location_id: fromId,
        p_to_location_id: toId,
        p_amount_kes: amt,
        p_note: note.trim() || null,
        p_shift_id: null,
        p_allow_auto_settle_override: overrideAutoSettle,
      });
      if (error) throw new Error(error.message);
      setAmount("");
      setNote("");
      setOverrideAutoSettle(false);
      await load();
    });
  }

  return (
    <>
      <OpsSectionTitle>Move money</OpsSectionTitle>
      <Text className="mb-3 text-sm leading-5 text-slate-600">
        Transfer between cash, M-Pesa tills, and bank accounts (e.g. banking cash or clearing a till).
      </Text>

      {loadError ? (
        <OpsCard>
          <Text className="text-sm text-amber-900">{loadError}</Text>
        </OpsCard>
      ) : locations.length === 0 ? (
        <OpsCard>
          <Text className="text-sm text-slate-600">
            No money locations yet. Register cash, tills, and banks in station settings (web) or finish opening setup.
          </Text>
        </OpsCard>
      ) : (
        <>
          <OpsCard>
            <Text className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Balances</Text>
            {locations.map((l) => (
              <OpsRow
                key={l.id}
                label={
                  l.till_number
                    ? `${l.label} (till ${l.till_number})`
                    : l.bank_name
                      ? `${l.label} · ${l.bank_name}`
                      : l.label
                }
                value={formatKes(Number(l.balance_kes))}
                hint={l.auto_settles_to_bank ? "Auto-settles to bank" : kindLabel(l.kind)}
              />
            ))}
          </OpsCard>

          <OpsCard>
            <SearchablePicker
              label="From"
              placeholder="Choose source"
              options={locationOptions}
              value={fromId}
              onChange={setFromId}
            />
            <SearchablePicker
              label="To"
              placeholder="Choose destination"
              options={toOptions}
              value={toId}
              onChange={setToId}
              disabled={!fromId}
            />
            <Field
              label="Amount (KES)"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0"
            />
            <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Banked morning cash" />
            {showAutoSettleOverride ? (
              <Pressable
                onPress={() => setOverrideAutoSettle((v) => !v)}
                className="mb-3 flex-row items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2"
              >
                <Text className="text-sm text-amber-950">{overrideAutoSettle ? "☑" : "☐"}</Text>
                <Text className="flex-1 text-sm text-amber-950">
                  Manual move even though this till auto-settles via Safaricom
                </Text>
              </Pressable>
            ) : null}
            <PrimaryButton
              label="Record transfer"
              onPress={() => void submitTransfer()}
              disabled={busy || !fromId || !toId || !amount}
            />
          </OpsCard>
        </>
      )}
    </>
  );
}