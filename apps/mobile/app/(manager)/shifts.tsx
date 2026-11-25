import { Text, View } from "react-native";
import { ManagerScreen, OpsCard } from "@/components/manager/manager-screen";
import { OpsEmptyState, OpsSectionTitle, StatusPill } from "@/components/manager/manager-ui";
import { ShiftActions } from "@/components/manager/shift-actions";
import { useManager } from "@/context/manager-context";
import { formatShortDate } from "@/lib/format-money";
import { shiftStatusLabel } from "@/lib/station-ops-data";

export default function ManagerShiftsScreen() {
  const { ops, canReviewShifts } = useManager();
  const shifts = ops?.shifts ?? [];

  return (
    <ManagerScreen
      title="Shifts"
      subtitle={canReviewShifts ? "Approve closes or send back to attendants" : "Sessions at this station"}
    >
      <OpsCard>
        {shifts.length === 0 ? (
          <OpsEmptyState icon="time-outline" title="No shifts yet" hint="Shifts appear when attendants open on the forecourt." />
        ) : (
          <>
            <OpsSectionTitle>Recent sessions</OpsSectionTitle>
            {shifts.map((s) => (
              <View key={s.id} className="border-b border-slate-100 py-3 last:border-b-0">
                <View className="flex-row items-start justify-between gap-2">
                  <View className="min-w-0 flex-1">
                    <Text className="text-sm font-bold text-slate-900">{s.shift_number}</Text>
                    <Text className="mt-0.5 text-xs text-slate-500">{s.employee_label}</Text>
                    <Text className="mt-0.5 text-[11px] text-slate-400">{formatShortDate(s.start_time)}</Text>
                  </View>
                  <StatusPill status={s.status} label={shiftStatusLabel(s.status)} />
                </View>
                <ShiftActions shift={s} />
              </View>
            ))}
          </>
        )}
      </OpsCard>
    </ManagerScreen>
  );
}