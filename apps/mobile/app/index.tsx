import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { createClient } from "@/lib/supabase";
import { resolveMobileAppMode, type MobileAppMode } from "@/lib/resolve-mobile-mode";

type BootState = { auth: false } | { auth: true; mode: MobileAppMode };

export default function Index() {
  const [boot, setBoot] = useState<BootState | null>(null);

  useEffect(() => {
    const supabase = createClient();
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setBoot({ auth: false });
        return;
      }
      const mode = await resolveMobileAppMode(supabase);
      setBoot({ auth: true, mode });
    })();
  }, []);

  if (boot === null) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (!boot.auth) return <Redirect href="/login" />;

  if (boot.mode === "manager") return <Redirect href="/(manager)" />;
  if (boot.mode === "attendant") return <Redirect href="/(main)" />;
  return <Redirect href="/unlinked" />;
}