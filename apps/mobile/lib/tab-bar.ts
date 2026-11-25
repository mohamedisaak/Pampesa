import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Space occupied by the tab bar (including Android system navigation inset). */
export const TAB_BAR_BASE_HEIGHT = 58;

export function useTabBarInset() {
  const insets = useSafeAreaInsets();
  return TAB_BAR_BASE_HEIGHT + Math.max(insets.bottom, Platform.OS === "android" ? 8 : 0);
}

export function useTabBarStyle() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, Platform.OS === "android" ? 10 : 6);

  return {
    tabBarActiveTintColor: "#0B5FFF",
    tabBarInactiveTintColor: "#334155",
    tabBarActiveBackgroundColor: "#EFF6FF",
    tabBarStyle: {
      backgroundColor: "#ffffff",
      borderTopColor: "#94a3b8",
      borderTopWidth: 1,
      height: TAB_BAR_BASE_HEIGHT + bottomPad,
      paddingTop: 6,
      paddingBottom: bottomPad,
      elevation: 12,
      shadowColor: "#000",
      shadowOpacity: 0.12,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: -3 },
    },
    tabBarLabelStyle: {
      fontSize: 12,
      fontWeight: "700" as const,
      marginTop: 2,
    },
    tabBarItemStyle: {
      paddingVertical: 2,
    },
  };
}