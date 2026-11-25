import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { moneySchema } from "@pampesa/validation";
import { useAttendant } from "@/context/attendant-context";
import {
  AppHeader,
  AppScreen,
  Banner,
  Card,
  EmptyLinkedState,
  Field,
  PrimaryButton,
  Chip,
  LoadingScreen,
} from "@/components/ui/mobile-ui";
import { createClient } from "@/lib/supabase";

export default function HomeScreen() {
  const router = useRouter();
  const {
    loading,
    workspace,
    busy,
    error,
    hasOpenShift,
    shift,
    orgId,
    stationId,
    setStationId,
    run,
    reconcileSummary,
    refresh,
  } = useAttendant();
  const [openingMpesa, setOpeningMpesa] = useState("0");
  const [openingCash, setOpeningCash] = useState("");

  if (loading) return <LoadingScreen />;
  if (!workspace?.linked || !workspace.employee) return <EmptyLinkedState />;

  return (
    <AppScreen>
      <AppHeader />
      {error ? <Banner message={error} tone="error" /> : null}
      {reconcileSummary ? <Banner message={reconcileSummary} /> : null}

      {(workspace.stations?.length ?? 0) > 1 ? (
        <Card>
          <Text className="mb-2 text-sm font-semibold text-slate-800">Your stations</Text>
          <View className="flex-row flex-wrap gap-2">
            {(workspace.stations ?? []).map((s) => (
              <Chip
                key={s.id}
                label={s.station_code}
                selected={stationId === s.id}
                onPress={() => setStationId(s.id)}
              />
            ))}
          </View>
        </Card>
      ) : null}

      {hasOpenShift && shift ? (
        <Card>
          <Text className="text-lg font-semibold text-slate-900">Shift in progress</Text>
          <Text className="mt-2 text-sm text-slate-600">
            M-Pesa opening balance: {shift.opening_m_pesa_balance} KES
          </Text>
          <Text className="mt-4 text-sm text-slate-500">
            Use the tabs below — Pumps, Till, Credit, then Close when you finish.
          </Text>
          <View className="mt-4 gap-2">
            <PrimaryButton label="Go to pumps" onPress={() => router.push("/(main)/pumps")} />
          </View>
        </Card>
      ) : (
        <Card>
          <Text className="text-lg font-semibold text-slate-900">Start your shift</Text>
          <Text className="mt-1 text-sm text-slate-500">Enter opening till balances, then take your pumps.</Text>
          <Field
            label="Opening M-Pesa (KES)"
            keyboardType="decimal-pad"
            value={openingMpesa}
            onChangeText={setOpeningMpesa}
          />
          <Field
            label="Opening cash (optional)"
            keyboardType="decimal-pad"
            value={openingCash}
            onChangeText={setOpeningCash}
          />
          <PrimaryButton
            label="Open shift"
            loading={busy}
            onPress={() =>
              void run(async () => {
                if (!orgId || !workspace.station?.id) throw new Error("Station not available");
                const mpesa = moneySchema.safeParse(openingMpesa.trim());
                if (!mpesa.success) throw new Error("Enter opening M-Pesa balance");
                const supabase = createClient();
                const { error: rpcError } = await supabase.rpc("open_attendant_shift", {
                  p_organisation_id: orgId,
                  p_station_id: workspace.station.id,
                  p_employee_id: workspace.employee!.id,
                  p_opening_m_pesa_balance: Number(mpesa.data),
                  p_opening_cash_balance: openingCash.trim() ? Number(openingCash.trim()) : null,
                  p_shift_type: "regular",
                });
                if (rpcError) throw new Error(rpcError.message);
                await refresh();
                router.push("/(main)/pumps");
              })
            }
          />
        </Card>
      )}

      <Card>
        <Text className="text-xs text-slate-500">
          Pull down on any tab to refresh after your supervisor reopens a shift.
        </Text>
      </Card>
    </AppScreen>
  );
}