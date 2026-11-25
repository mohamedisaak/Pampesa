import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import type { ColorValue } from "react-native";
import { useEffect, useState } from "react";
import { ManagerProvider } from "@/context/manager-context";
import { LoadingScreen } from "@/components/ui/mobile-ui";
import { createClient } from "@/lib/supabase";
import { useTabBarStyle } from "@/lib/tab-bar";

type TabIconName = keyof typeof Ionicons.glyphMap;

function TabIcon({ name, color, focused }: { name: TabIconName; color: ColorValue; focused: boolean }) {
  const resolved = typeof color === "string" ? color : "#334155";
  return <Ionicons name={name} size={focused ? 26 : 24} color={resolved} />;
}

function ManagerTabs() {
  const tabBar = useTabBarStyle();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: tabBar.tabBarActiveTintColor,
        tabBarInactiveTintColor: tabBar.tabBarInactiveTintColor,
        tabBarActiveBackgroundColor: tabBar.tabBarActiveBackgroundColor,
        tabBarStyle: tabBar.tabBarStyle,
        tabBarLabelStyle: tabBar.tabBarLabelStyle,
        tabBarItemStyle: tabBar.tabBarItemStyle,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Today",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "sunny" : "sunny-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="shifts"
        options={{
          title: "Shifts",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "time" : "time-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="tanks"
        options={{
          title: "Tanks",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "water" : "water-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="spending"
        options={{
          title: "Spend",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "receipt" : "receipt-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: "Credit",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "people" : "people-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: "Reports",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "bar-chart" : "bar-chart-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen name="web" options={{ href: null }} />
    </Tabs>
  );
}

export default function ManagerLayout() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login");
      } else {
        setReady(true);
      }
    });
  }, [router]);

  if (!ready) return <LoadingScreen />;

  return (
    <ManagerProvider>
      <ManagerTabs />
    </ManagerProvider>
  );
}