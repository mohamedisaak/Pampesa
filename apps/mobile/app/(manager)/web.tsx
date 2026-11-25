import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StationWebView } from "@/components/station-web-view";
import { SignOutButton } from "@/components/sign-out-button";
import { useManager } from "@/context/manager-context";

export default function ManagerWebScreen() {
  const router = useRouter();
  const { ops, bootstrap, signOut, webDashboardAvailable } = useManager();

  const nextPath =
    bootstrap?.orgId && ops?.station.id
      ? `/dashboard/org/${bootstrap.orgId}/stations/${ops.station.id}`
      : "/dashboard";

  if (!webDashboardAvailable) {
    return (
      <SafeAreaView className="flex-1 bg-white px-6">
        <View className="flex-1 justify-center">
          <Text className="text-base font-semibold text-slate-900">Web dashboard</Text>
          <Text className="mt-2 text-sm text-slate-600">
            Set EXPO_PUBLIC_STATION_WEB_URL in apps/mobile/.env to open profit, reports, and settings here.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-100" edges={["top", "left", "right"]}>
      <View className="flex-row items-center justify-between bg-brand px-4 py-3">
        <View>
          <Text className="text-base font-bold text-white">Full web dashboard</Text>
          <Text className="text-xs text-white/75">Profit, reports, team, settings</Text>
        </View>
        <SignOutButton onPress={() => void signOut()} variant="onBrand" />
      </View>
      <View className="flex-1">
        <StationWebView nextPath={nextPath} onSignedOut={() => router.replace("/login")} />
      </View>
    </SafeAreaView>
  );
}