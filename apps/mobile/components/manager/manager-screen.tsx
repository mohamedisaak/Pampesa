import type { ReactNode } from "react";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ManagerStationPicker, useManager } from "@/context/manager-context";
import { SignOutButton } from "@/components/sign-out-button";
import { Banner, LoadingScreen } from "@/components/ui/mobile-ui";
import { useTabBarInset } from "@/lib/tab-bar";

export function ManagerScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { loading, refreshing, error, actionError, ops, refresh, bootstrap, signOut } = useManager();
  const tabBarInset = useTabBarInset();
  const [signingOut, setSigningOut] = useState(false);

  if (loading && !ops) return <LoadingScreen />;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-100" edges={["top", "left", "right"]}>
      <View className="bg-brand px-4 pb-5 pt-1 shadow-md">
        <View className="mb-1 flex-row items-start justify-between gap-2">
          <View className="min-w-0 flex-1">
            <Text className="text-[22px] font-bold tracking-tight text-white">{title}</Text>
            {subtitle ? <Text className="mt-1 text-sm leading-5 text-white/85">{subtitle}</Text> : null}
          </View>
          <SignOutButton onPress={() => void handleSignOut()} busy={signingOut} variant="onBrand" />
        </View>
        {ops ? (
          <View className="mt-3 flex-row flex-wrap items-center gap-x-2 gap-y-1">
            <View className="rounded-full bg-white/15 px-3 py-1">
              <Text className="text-xs font-semibold text-white">
                {ops.station.name} · {ops.station.station_code}
              </Text>
            </View>
            {bootstrap?.orgName ? (
              <Text className="text-xs text-white/70">{bootstrap.orgName}</Text>
            ) : null}
          </View>
        ) : null}
      </View>
      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingTop: 14, paddingBottom: tabBarInset + 24 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor="#0B5FFF" />
        }
        keyboardShouldPersistTaps="handled"
      >
        <ManagerStationPicker />
        {error ? <Banner message={error} tone="error" /> : null}
        {actionError ? <Banner message={actionError} tone="error" /> : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function OpsCard({ children }: { children: ReactNode }) {
  return (
    <View
      className="mb-3 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4"
      style={{
        shadowColor: "#0f172a",
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 2,
      }}
    >
      {children}
    </View>
  );
}

export function OpsRow({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <View className="flex-row items-start justify-between border-b border-slate-100 py-3 last:border-b-0">
      <View className="mr-3 min-w-0 flex-1">
        <Text className="text-sm font-medium text-slate-800">{label}</Text>
        {hint ? <Text className="mt-0.5 text-xs text-slate-500">{hint}</Text> : null}
      </View>
      <Text className="shrink-0 text-sm font-bold text-slate-900">{value}</Text>
    </View>
  );
}