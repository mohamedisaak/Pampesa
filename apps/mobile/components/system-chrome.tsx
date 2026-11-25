import { useEffect } from "react";
import { Platform } from "react-native";
import * as NavigationBar from "expo-navigation-bar";
import * as SystemUI from "expo-system-ui";

/** Keeps Android system navigation from sitting on top of the app tab bar. */
export function SystemChrome() {
  useEffect(() => {
    if (Platform.OS !== "android") return;

    void (async () => {
      try {
        await SystemUI.setBackgroundColorAsync("#f1f5f9");
        await NavigationBar.setBackgroundColorAsync("#ffffff");
        await NavigationBar.setButtonStyleAsync("dark");
        await NavigationBar.setPositionAsync("relative");
        await NavigationBar.setVisibilityAsync("visible");
      } catch {
        // Expo Go may not support all APIs; safe area padding still applies.
      }
    })();
  }, []);

  return null;
}