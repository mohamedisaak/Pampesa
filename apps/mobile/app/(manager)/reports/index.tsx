import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ManagerScreen, OpsCard } from "@/components/manager/manager-screen";
import { MoneyMovementSection } from "@/components/manager/money-movement-section";
import { OpsSectionTitle } from "@/components/manager/manager-ui";
import { useManager } from "@/context/manager-context";

type ReportLink = { id: string; label: string; subtitle: string; href: string };

export default function ManagerReportsIndex() {
  const router = useRouter();
  const { ops, bootstrap, busy, runAction, refreshing } = useManager();
  const orgId = bootstrap?.orgId;
  const stationId = ops?.station.id;
  const [refreshToken, setRefreshToken] = useState(0);

  const reportLinks: ReportLink[] = [
    {
      id: "hub",
      label: "Reports hub",
      subtitle: "Sales, expenses, credit, shift variances",
      href: "/(manager)/reports/hub",
    },
    {
      id: "profit",
      label: "Profit",
      subtitle: "Today, week, month, or custom — share as PDF",
      href: "/(manager)/reports/profit",
    },
    {
      id: "statements",
      label: "Customer statements",
      subtitle: "View in app or share PDF",
      href: "/(manager)/reports/statements",
    },
  ];

  useEffect(() => {
    if (!refreshing) setRefreshToken((n) => n + 1);
  }, [refreshing]);

  return (
    <ManagerScreen title="Reports" subtitle="Statements and money between cash, tills, and bank">
      <OpsSectionTitle>Reports & statements</OpsSectionTitle>
      <OpsCard>
        {reportLinks.map((link, index) => (
          <Pressable
            key={link.id}
            onPress={() => router.push(link.href as never)}
            className={`flex-row items-center gap-3 py-3 ${index < reportLinks.length - 1 ? "border-b border-slate-100" : ""}`}
          >
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-brand/10">
              <Ionicons name="document-text-outline" size={22} color="#0B5FFF" />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="text-base font-semibold text-slate-900">{link.label}</Text>
              <Text className="text-xs text-slate-500">{link.subtitle}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
          </Pressable>
        ))}
      </OpsCard>

      {orgId && stationId ? (
        <MoneyMovementSection
          orgId={orgId}
          stationId={stationId}
          busy={busy}
          runAction={runAction}
          refreshToken={refreshToken}
        />
      ) : null}
    </ManagerScreen>
  );
}