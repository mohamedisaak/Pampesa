import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

type Props = {
  onPress: () => void;
  /** Light text on brand header */
  variant?: "onBrand" | "onLight";
  busy?: boolean;
  compact?: boolean;
};

export function SignOutButton({ onPress, variant = "onBrand", busy, compact }: Props) {
  const onBrand = variant === "onBrand";
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Sign out"
      className={`flex-row items-center gap-1.5 rounded-full px-3 py-1.5 ${
        onBrand ? "bg-white/15" : "border border-slate-200 bg-white"
      } ${busy ? "opacity-60" : ""} ${compact ? "" : ""}`}
    >
      {busy ? (
        <ActivityIndicator color={onBrand ? "#fff" : "#0B5FFF"} size="small" />
      ) : (
        <Ionicons name="log-out-outline" size={16} color={onBrand ? "#ffffff" : "#64748b"} />
      )}
      <Text className={`text-xs font-semibold ${onBrand ? "text-white" : "text-slate-700"}`}>Sign out</Text>
    </Pressable>
  );
}

export function SignOutCard({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  return (
    <View className="mt-2">
      <Pressable
        onPress={onPress}
        disabled={busy}
        className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-4"
      >
        {busy ? (
          <ActivityIndicator color="#0B5FFF" />
        ) : (
          <>
            <Ionicons name="log-out-outline" size={20} color="#dc2626" />
            <Text className="text-base font-semibold text-red-600">Sign out</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}