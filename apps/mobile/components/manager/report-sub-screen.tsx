import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useTabBarInset } from "@/lib/tab-bar";

type Props = {
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  children: ReactNode;
};

export function ReportSubScreen({ title, subtitle, headerRight, children }: Props) {
  const router = useRouter();
  const tabBarInset = useTabBarInset();

  return (
    <SafeAreaView className="flex-1 bg-slate-100" edges={["top", "left", "right"]}>
      <View className="border-b border-slate-200 bg-white px-4 py-3">
        <Pressable onPress={() => router.back()} className="mb-2 self-start">
          <Text className="text-sm font-semibold text-brand">← Reports</Text>
        </Pressable>
        <View className="flex-row items-start justify-between gap-2">
          <View className="min-w-0 flex-1">
            <Text className="text-xl font-bold text-slate-900">{title}</Text>
            {subtitle ? <Text className="mt-0.5 text-sm text-slate-500">{subtitle}</Text> : null}
          </View>
          {headerRight}
        </View>
      </View>
      <ScrollView
        className="flex-1 px-4 pt-3"
        contentContainerStyle={{ paddingBottom: tabBarInset + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}