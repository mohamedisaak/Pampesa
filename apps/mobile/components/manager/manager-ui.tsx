import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

type IconName = ComponentProps<typeof Ionicons>["name"];

export type QuickAction = {
  key: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
};

export function ManagerQuickActions({ actions }: { actions: QuickAction[] }) {
  if (actions.length === 0) return null;
  return (
    <View className="mb-4 flex-row gap-2.5">
      {actions.map((action) => {
        const primary = Boolean(action.primary);
        return (
          <Pressable
            key={action.key}
            disabled={action.disabled}
            onPress={action.onPress}
            className={`min-h-[92px] flex-1 items-center justify-center rounded-2xl px-1.5 py-3 ${
              primary ? "bg-brand" : "border border-slate-200/80 bg-white"
            } ${action.disabled ? "opacity-45" : ""}`}
            style={
              primary
                ? { elevation: 3, shadowColor: "#0B5FFF", shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } }
                : { elevation: 2, shadowColor: "#0f172a", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }
            }
          >
            <View
              className={`mb-2 h-10 w-10 items-center justify-center rounded-full ${
                primary ? "bg-white/20" : "bg-blue-50"
              }`}
            >
              <Ionicons name={action.icon} size={22} color={primary ? "#ffffff" : "#0B5FFF"} />
            </View>
            <Text
              numberOfLines={2}
              className={`text-center text-[11px] font-semibold leading-[14px] ${
                primary ? "text-white" : "text-slate-700"
              }`}
            >
              {action.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ManagerInlineButton({
  label,
  onPress,
  disabled,
  tone = "brand",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "brand" | "muted";
}) {
  const brand = tone === "brand";
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      className={`rounded-full px-3.5 py-1.5 ${brand ? "bg-brand" : "border border-slate-200 bg-slate-50"} ${
        disabled ? "opacity-45" : ""
      }`}
    >
      <Text className={`text-xs font-semibold ${brand ? "text-white" : "text-slate-700"}`}>{label}</Text>
    </Pressable>
  );
}

export function OpsEmptyState({
  icon,
  title,
  hint,
}: {
  icon: IconName;
  title: string;
  hint?: string;
}) {
  return (
    <View className="items-center py-6">
      <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-slate-100">
        <Ionicons name={icon} size={28} color="#94a3b8" />
      </View>
      <Text className="text-sm font-medium text-slate-700">{title}</Text>
      {hint ? <Text className="mt-1 max-w-[240px] text-center text-xs leading-5 text-slate-400">{hint}</Text> : null}
    </View>
  );
}

export function StatusPill({ label, status }: { label: string; status: string }) {
  const tones: Record<string, { bg: string; text: string }> = {
    open: { bg: "bg-emerald-50", text: "text-emerald-700" },
    reopened: { bg: "bg-sky-50", text: "text-sky-700" },
    submitted: { bg: "bg-amber-50", text: "text-amber-800" },
    approved: { bg: "bg-blue-50", text: "text-blue-700" },
    locked: { bg: "bg-slate-100", text: "text-slate-600" },
  };
  const tone = tones[status] ?? { bg: "bg-slate-100", text: "text-slate-600" };
  return (
    <View className={`rounded-full px-2.5 py-0.5 ${tone.bg}`}>
      <Text className={`text-[10px] font-bold uppercase tracking-wide ${tone.text}`}>{label}</Text>
    </View>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View className="min-w-[46%] flex-1 rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
      <Text className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</Text>
      <Text className="mt-1 text-lg font-bold text-slate-900">{value}</Text>
      {hint ? <Text className="mt-0.5 text-[11px] text-slate-400">{hint}</Text> : null}
    </View>
  );
}

export function OpsSectionTitle({ children }: { children: ReactNode }) {
  return <Text className="mb-3 text-sm font-bold text-slate-900">{children}</Text>;
}