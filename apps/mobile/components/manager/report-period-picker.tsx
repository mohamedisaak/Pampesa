import { Text, View } from "react-native";
import { Chip, Field, PrimaryButton } from "@/components/ui/mobile-ui";

export type PeriodPreset = "day" | "week" | "month" | "custom";

type Props = {
  preset: PeriodPreset;
  dateFrom: string;
  dateTo: string;
  busy?: boolean;
  onPreset: (p: PeriodPreset) => void;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  onRun: () => void;
};

export function ReportPeriodPicker({
  preset,
  dateFrom,
  dateTo,
  busy,
  onPreset,
  onFrom,
  onTo,
  onRun,
}: Props) {
  return (
    <View className="mb-3">
      <Text className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Period</Text>
      <View className="mb-2 flex-row flex-wrap gap-2">
        {(
          [
            ["day", "Today"],
            ["week", "7 days"],
            ["month", "30 days"],
            ["custom", "Custom"],
          ] as const
        ).map(([id, label]) => (
          <Chip key={id} selected={preset === id} label={label} onPress={() => onPreset(id)} />
        ))}
      </View>
      {preset === "custom" ? (
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Field label="From" value={dateFrom} onChangeText={onFrom} placeholder="YYYY-MM-DD" />
          </View>
          <View className="flex-1">
            <Field label="To" value={dateTo} onChangeText={onTo} placeholder="YYYY-MM-DD" />
          </View>
        </View>
      ) : (
        <Text className="mb-2 text-sm text-slate-600">
          {dateFrom === dateTo ? dateFrom : `${dateFrom} → ${dateTo}`}
        </Text>
      )}
      <PrimaryButton label={busy ? "Loading…" : "Update"} onPress={onRun} disabled={busy} />
    </View>
  );
}