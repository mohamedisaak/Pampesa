import { Text, View } from "react-native";
import { useState } from "react";
import { meterReadingSchema } from "@pampesa/validation";
import { useRouter } from "expo-router";
import { useAttendant } from "@/context/attendant-context";
import {
  AppHeader,
  AppScreen,
  Banner,
  Card,
  Field,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "@/components/ui/mobile-ui";
import { createClient } from "@/lib/supabase";
import { ShiftReconciliationSummary } from "@/components/shift-reconciliation-summary";
import { parseReconcileResult, reconcileOutcomeHeadline } from "@/lib/reconcile-result";

type NozzleAssignment = NonNullable<
  NonNullable<ReturnType<typeof useAttendant>["workspace"]>["nozzle_assignments"]
>[number];

function hasSavedClosing(a: NozzleAssignment): boolean {
  return a.closing_reading != null && a.closing_reading !== "";
}

export default function CloseScreen() {
  const router = useRouter();
  const {
    orgId,
    shift,
    busy,
    error,
    run,
    workspace,
    nozzleLabel,
    setReconcileSummary,
    reconcileResult,
    setReconcileResult,
  } = useAttendant();
  const [closingByAssignment, setClosingByAssignment] = useState<Record<string, string>>({});
  const [editingAssignmentIds, setEditingAssignmentIds] = useState<Set<string>>(new Set());

  if (!shift || !orgId) {
    return (
      <AppScreen>
        <AppHeader />
        <Banner message="Open a shift from Home first." />
      </AppScreen>
    );
  }

  const activeAssignments = (workspace?.nozzle_assignments ?? []).filter((a) => a.status === "active");

  const showClosingForm = (a: NozzleAssignment) => !hasSavedClosing(a) || editingAssignmentIds.has(a.id);

  return (
    <AppScreen>
      <AppHeader />
      {error ? <Banner message={error} tone="error" /> : null}

      <Card>
        <SectionTitle
          title="Closing meter readings"
          subtitle="Enter closing litres for every nozzle you used. Save each row before calculating."
        />
        {activeAssignments.length === 0 ? (
          <Text className="text-sm text-slate-500">Record opening readings on the Pumps tab first.</Text>
        ) : (
          activeAssignments.map((a) => (
            <View key={a.id} className="mb-4 rounded-xl border border-slate-100 bg-slate-50 p-3">
              <Text className="mb-1 text-sm font-semibold text-slate-800">{nozzleLabel(a.nozzle_id)}</Text>
              <Text className="mb-2 text-xs text-slate-500">Opening {a.opening_reading} L</Text>
              {showClosingForm(a) ? (
                <>
                  <Field
                    label="Closing litres"
                    keyboardType="decimal-pad"
                    value={closingByAssignment[a.id] ?? ""}
                    onChangeText={(v) => setClosingByAssignment((prev) => ({ ...prev, [a.id]: v }))}
                  />
                  <PrimaryButton
                    label="Save closing"
                    loading={busy}
                    onPress={() =>
                      void run(async () => {
                        const raw = closingByAssignment[a.id] ?? "";
                        const parsed = meterReadingSchema.safeParse(raw.trim());
                        if (!parsed.success) throw new Error("Enter closing litres");
                        const supabase = createClient();
                        const { error: rpcError } = await supabase.rpc("record_assignment_closing", {
                          p_organisation_id: orgId,
                          p_assignment_id: a.id,
                          p_closing_reading: Number(parsed.data),
                        });
                        if (rpcError) throw new Error(rpcError.message);
                        setClosingByAssignment((prev) => {
                          const next = { ...prev };
                          delete next[a.id];
                          return next;
                        });
                        setEditingAssignmentIds((prev) => {
                          const next = new Set(prev);
                          next.delete(a.id);
                          return next;
                        });
                      })
                    }
                  />
                  {hasSavedClosing(a) ? (
                    <SecondaryButton
                      label="Cancel"
                      disabled={busy}
                      onPress={() => {
                        setClosingByAssignment((prev) => {
                          const next = { ...prev };
                          delete next[a.id];
                          return next;
                        });
                        setEditingAssignmentIds((prev) => {
                          const next = new Set(prev);
                          next.delete(a.id);
                          return next;
                        });
                      }}
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <Text className="mb-1 text-xs font-medium uppercase text-slate-500">Closing litres</Text>
                  <Text className="mb-2 text-lg font-semibold text-slate-900">{a.closing_reading} L</Text>
                  <Text className="mb-3 text-xs text-emerald-600">Saved</Text>
                  <SecondaryButton
                    label="Update closing"
                    disabled={busy}
                    onPress={() => {
                      setClosingByAssignment((prev) => ({
                        ...prev,
                        [a.id]: a.closing_reading ?? "",
                      }));
                      setEditingAssignmentIds((prev) => {
                        const next = new Set(prev);
                        next.add(a.id);
                        return next;
                      });
                    }}
                  />
                </>
              )}
            </View>
          ))
        )}
      </Card>

      <Card>
        <SectionTitle
          title="Finish shift"
          subtitle="Complete Till tab first, then calculate. Review the summary before submitting."
        />
        <View className="gap-3">
          {reconcileResult ? (
            <>
              <SectionTitle title="Shift summary" subtitle="Check cash variance and fix any items still needed." />
              <ShiftReconciliationSummary result={reconcileResult} />
              {reconcileResult.outcome === "shortage" || reconcileResult.outcome === "surplus" ? (
                <Text className="text-sm text-slate-600">
                  You can update Till or meter readings, then tap Recalculate before submitting.
                </Text>
              ) : null}
            </>
          ) : (
            <Text className="text-sm text-slate-500">
              Calculate totals from your nozzle readings, till movements, and cash counted.
            </Text>
          )}
          <PrimaryButton
            label={reconcileResult ? "Recalculate shift" : "Calculate shift"}
            loading={busy}
            onPress={() =>
              void run(async () => {
                const supabase = createClient();
                const { data, error: rpcError } = await supabase.rpc("reconcile_shift", {
                  p_organisation_id: orgId,
                  p_shift_id: shift.id,
                });
                if (rpcError) throw new Error(rpcError.message);
                const parsed = parseReconcileResult(data);
                if (!parsed) throw new Error("Could not read shift calculation");
                setReconcileResult(parsed);
                setReconcileSummary(reconcileOutcomeHeadline(parsed));
              })
            }
          />
          <SecondaryButton
            label="Submit for approval"
            disabled={busy || !reconcileResult}
            onPress={() =>
              void run(async () => {
                const supabase = createClient();
                const { error: rpcError } = await supabase.rpc("submit_shift", {
                  p_organisation_id: orgId,
                  p_shift_id: shift.id,
                });
                if (rpcError) throw new Error(rpcError.message);
                setReconcileResult(null);
                setReconcileSummary("Submitted to supervisor for approval.");
                router.replace("/(main)");
              })
            }
          />
        </View>
      </Card>
    </AppScreen>
  );
}