import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SignOutButton } from "@/components/sign-out-button";
import { useAttendant } from "@/context/attendant-context";
import { useTabBarInset } from "@/lib/tab-bar";

export function AppScreen({ children }: { children: ReactNode }) {
  const tabBarInset = useTabBarInset();

  return (
    <SafeAreaView className="flex-1 bg-slate-100" edges={["top", "left", "right"]}>
      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: tabBarInset + 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <View className={`mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      {children}
    </View>
  );
}

export function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View className="mb-3">
      <Text className="text-base font-semibold text-slate-900">{title}</Text>
      {subtitle ? <Text className="mt-0.5 text-sm text-slate-500">{subtitle}</Text> : null}
    </View>
  );
}

export function Field({
  label,
  ...props
}: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View className="mb-3">
      <Text className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</Text>
      <TextInput
        className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-base text-slate-900"
        placeholderTextColor="#94a3b8"
        {...props}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  className = "",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
}) {
  return (
    <Pressable
      className={`items-center rounded-xl bg-brand py-4 shadow-sm ${disabled ? "opacity-50" : ""} ${className}`}
      disabled={disabled || loading}
      onPress={onPress}
    >
      {loading ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text className="text-base font-semibold text-white">{label}</Text>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      className={`items-center rounded-xl border border-brand bg-white py-3.5 ${disabled ? "opacity-50" : ""}`}
      disabled={disabled}
      onPress={onPress}
    >
      <Text className="text-base font-semibold text-brand">{label}</Text>
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`rounded-full border px-3 py-2 ${selected ? "border-brand bg-brand/10" : "border-slate-200 bg-white"}`}
    >
      <Text className={`text-sm ${selected ? "font-semibold text-brand" : "text-slate-700"}`}>{label}</Text>
    </Pressable>
  );
}

export function AppHeader() {
  const { workspace, signOut, shift } = useAttendant();

  return (
    <View className="mb-4 rounded-2xl bg-brand px-4 py-4 shadow-md">
      <View className="flex-row items-start justify-between gap-2">
        <View className="min-w-0 flex-1 pr-1">
          <Text className="text-lg font-bold text-white">Pampesa</Text>
          {workspace?.employee ? (
            <>
              <Text className="mt-1 text-sm text-white/90">
                {workspace.employee.full_name} · #{workspace.employee.employee_number}
              </Text>
              {workspace.station ? (
                <Text className="text-xs text-white/75">
                  {workspace.station.name} ({workspace.station.station_code})
                </Text>
              ) : null}
            </>
          ) : (
            <Text className="mt-1 text-sm text-white/85">Attendant workspace</Text>
          )}
        </View>
        <SignOutButton onPress={signOut} variant="onBrand" />
      </View>
      {shift ? (
        <View className="mt-3 rounded-xl bg-white/15 px-3 py-2">
          <Text className="text-xs font-medium text-white/80">Active shift</Text>
          <Text className="text-sm font-semibold text-white">
            {shift.shift_number} · {shift.status}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function Banner({ message, tone = "info" }: { message: string; tone?: "info" | "error" }) {
  const styles =
    tone === "error"
      ? "border-red-200 bg-red-50"
      : "border-brand/30 bg-brand/5";
  const text = tone === "error" ? "text-red-700" : "text-brand";
  return (
    <View className={`mb-4 rounded-xl border px-3 py-2.5 ${styles}`}>
      <Text className={`text-sm ${text}`}>{message}</Text>
    </View>
  );
}

export function EmptyLinkedState() {
  const { workspace, signOut } = useAttendant();
  return (
    <SafeAreaView className="flex-1 justify-center bg-slate-100 px-6">
      <Text className="text-2xl font-bold text-brand">Pampesa</Text>
      <Text className="mt-4 text-base leading-6 text-slate-600">
        {workspace?.message ??
          "Your login is not linked to an employee. Ask your manager to set up mobile login in station setup."}
      </Text>
      <Pressable className="mt-8 items-center rounded-xl border border-slate-300 bg-white py-3" onPress={signOut}>
        <Text className="font-semibold text-slate-800">Sign out</Text>
      </Pressable>
    </SafeAreaView>
  );
}

export function LoadingScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-slate-100">
      <ActivityIndicator size="large" color="#0B5FFF" />
    </View>
  );
}