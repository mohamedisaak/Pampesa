import { Text, View } from "react-native";
import { useEffect, useMemo, useState } from "react";
import { meterReadingSchema } from "@pampesa/validation";
import { useAttendant } from "@/context/attendant-context";
import {
  AppHeader,
  AppScreen,
  Banner,
  Card,
  Chip,
  Field,
  PrimaryButton,
  SectionTitle,
} from "@/components/ui/mobile-ui";
import { createClient } from "@/lib/supabase";

export default function PumpsScreen() {
  const {
    workspace,
    orgId,
    shift,
    busy,
    error,
    run,
    assignedNozzleIds,
    configuredNozzles,
    nozzleLabel,
  } = useAttendant();

  const [nozzleId, setNozzleId] = useState("");
  const [openingReading, setOpeningReading] = useState("");

  const takenMachineId = useMemo(() => {
    const assignments = workspace?.machine_assignments ?? [];
    return assignments[0]?.machine_id ?? null;
  }, [workspace?.machine_assignments]);

  const nozzlesOnTakenMachine = useMemo(
    () => configuredNozzles.filter((n) => takenMachineId !== null && n.machine_id === takenMachineId),
    [configuredNozzles, takenMachineId]
  );

  const availableNozzles = useMemo(
    () => nozzlesOnTakenMachine.filter((n) => !assignedNozzleIds.has(n.id)),
    [nozzlesOnTakenMachine, assignedNozzleIds]
  );

  const selectedNozzle = useMemo(() => {
    if (availableNozzles.some((n) => n.id === nozzleId)) return nozzleId;
    return availableNozzles[0]?.id ?? "";
  }, [availableNozzles, nozzleId]);

  const selectedNozzleMeta = useMemo(
    () => configuredNozzles.find((n) => n.id === selectedNozzle),
    [configuredNozzles, selectedNozzle]
  );

  useEffect(() => {
    if (nozzleId && !availableNozzles.some((n) => n.id === nozzleId)) {
      setNozzleId("");
    }
  }, [availableNozzles, nozzleId]);

  useEffect(() => {
    const last = selectedNozzleMeta?.last_closing_reading;
    if (last != null && String(last) !== "") {
      setOpeningReading(String(last));
    } else {
      setOpeningReading("");
    }
  }, [selectedNozzle, selectedNozzleMeta?.last_closing_reading]);

  if (!shift || !orgId) {
    return (
      <AppScreen>
        <AppHeader />
        <Banner message="Open a shift from Home first." />
      </AppScreen>
    );
  }

  const takenMachine = takenMachineId
    ? workspace?.machines?.find((m) => m.id === takenMachineId)
    : undefined;

  return (
    <AppScreen>
      <AppHeader />
      {error ? <Banner message={error} tone="error" /> : null}

      <Card>
        <SectionTitle
          title="Pump machines"
          subtitle="Take one pump for this shift. Up to two attendants may share the same machine."
        />
        {takenMachine ? (
          <View className="mb-2 flex-row items-center rounded-xl bg-slate-50 px-3 py-2">
            <Text className="text-sm font-medium text-slate-800">
              {takenMachine.name} · {takenMachine.machine_number}
            </Text>
            <Text className="ml-auto text-xs text-emerald-600">On shift</Text>
          </View>
        ) : (
          <>
            <Text className="mb-3 text-sm text-slate-500">Choose the pump you will operate.</Text>
            <View className="flex-row flex-wrap gap-2">
              {(workspace?.machines ?? []).map((m) => (
                <Chip
                  key={m.id}
                  label={`Take ${m.name}`}
                  onPress={() =>
                    void run(async () => {
                      const supabase = createClient();
                      const { error: rpcError } = await supabase.rpc("assign_shift_machine", {
                        p_organisation_id: orgId,
                        p_shift_id: shift.id,
                        p_machine_id: m.id,
                      });
                      if (rpcError) throw new Error(rpcError.message);
                    })
                  }
                />
              ))}
            </View>
          </>
        )}
      </Card>

      {takenMachineId ? (
      <Card>
        <SectionTitle
          title="Opening meter readings"
          subtitle={`Record opening litres on each nozzle for ${takenMachine?.name ?? "your pump"}.`}
        />
        {(workspace?.nozzle_assignments ?? [])
          .filter((a) => a.status === "active")
          .filter((a) => nozzlesOnTakenMachine.some((n) => n.id === a.nozzle_id))
          .map((a) => (
            <View key={a.id} className="mb-2 border-b border-slate-100 pb-2">
              <Text className="text-sm font-medium text-slate-800">{nozzleLabel(a.nozzle_id)}</Text>
              <Text className="text-sm text-slate-500">Opening {a.opening_reading} L · saved</Text>
            </View>
          ))}

        {availableNozzles.length > 0 ? (
          <>
            <Text className="mb-2 text-xs font-medium text-slate-500">Select nozzle</Text>
            <View className="mb-3 flex-row flex-wrap gap-2">
              {availableNozzles.map((n) => (
                <Chip
                  key={n.id}
                  label={nozzleLabel(n.id)}
                  selected={selectedNozzle === n.id}
                  onPress={() => setNozzleId(n.id)}
                />
              ))}
            </View>
            {selectedNozzleMeta?.last_closing_reading != null &&
            String(selectedNozzleMeta.last_closing_reading) !== "" ? (
              <Text className="mb-2 text-sm text-amber-800">
                Opening must match last closing: {String(selectedNozzleMeta.last_closing_reading)} L
              </Text>
            ) : (
              <Text className="mb-2 text-sm text-slate-500">
                No previous closing on file for this nozzle — enter the meter reading as shown.
              </Text>
            )}
            <Field
              label="Opening litres"
              keyboardType="decimal-pad"
              value={openingReading}
              onChangeText={setOpeningReading}
              placeholder="e.g. 5000.000"
            />
            <PrimaryButton
              label="Save opening reading"
              loading={busy}
              onPress={() =>
                void run(async () => {
                  const reading = meterReadingSchema.safeParse(openingReading.trim());
                  const id = selectedNozzle;
                  if (!reading.success || !id) throw new Error("Pick a nozzle and enter opening litres");
                  const supabase = createClient();
                  const { error: rpcError } = await supabase.rpc("assign_shift_nozzle", {
                    p_organisation_id: orgId,
                    p_shift_id: shift.id,
                    p_nozzle_id: id,
                    p_opening_reading: Number(reading.data),
                  });
                  if (rpcError) throw new Error(rpcError.message);
                  setOpeningReading("");
                  setNozzleId("");
                })
              }
            />
          </>
        ) : (
          <Text className="text-sm text-emerald-700">All nozzles on this pump have opening readings.</Text>
        )}
      </Card>
      ) : null}
    </AppScreen>
  );
}