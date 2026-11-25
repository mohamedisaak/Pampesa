import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import type { ColorValue } from "react-native";
import { useEffect, useState } from "react";
import { AttendantProvider, useAttendant } from "@/context/attendant-context";
import { LoadingScreen } from "@/components/ui/mobile-ui";
import { createClient } from "@/lib/supabase";
import { useTabBarStyle } from "@/lib/tab-bar";

type TabIconName = keyof typeof Ionicons.glyphMap;

function TabIcon({ name, color, focused }: { name: TabIconName; color: ColorValue; focused: boolean }) {
  const resolved = typeof color === "string" ? color : "#334155";
  return <Ionicons name={name} size={focused ? 26 : 24} color={resolved} />;
}

function TabNavigator() {
  const { hasOpenShift, loading } = useAttendant();
  const tabBar = useTabBarStyle();

  if (loading) {
    return <LoadingScreen />;
  }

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
          title: "Home",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "home" : "home-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="pumps"
        options={{
          title: "Pumps",
          href: hasOpenShift ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "water" : "water-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="till"
        options={{
          title: "Till",
          href: hasOpenShift ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "cash" : "cash-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="credit"
        options={{
          title: "Credit",
          href: hasOpenShift ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "people" : "people-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="close"
        options={{
          title: "Close",
          href: hasOpenShift ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "checkmark-circle" : "checkmark-circle-outline"} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? "person" : "person-outline"} color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

export default function MainLayout() {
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

  if (!ready) {
    return <LoadingScreen />;
  }

  return (
    <AttendantProvider>
      <TabNavigator />
    </AttendantProvider>
  );
}