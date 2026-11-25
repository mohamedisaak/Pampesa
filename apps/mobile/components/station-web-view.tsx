import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import WebView, { type WebViewNavigation } from "react-native-webview";
import { createClient } from "@/lib/supabase";
import { stationWebHandoffUrl, stationWebBaseUrl } from "@/lib/station-web";

type Props = {
  nextPath?: string;
  onSignedOut?: () => void;
};

export function StationWebView({ nextPath = "/dashboard", onSignedOut }: Props) {
  const [uri, setUri] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const prepare = useCallback(async () => {
    setLoadError(null);
    const base = stationWebBaseUrl();
    if (!base) {
      setLoadError(
        "Set EXPO_PUBLIC_STATION_WEB_URL in apps/mobile/.env (use your computer’s LAN IP in dev, not localhost on a phone)."
      );
      return;
    }

    const supabase = createClient();
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) {
      setLoadError("Your session expired. Sign in again.");
      onSignedOut?.();
      return;
    }

    const handoff = stationWebHandoffUrl(
      data.session.access_token,
      data.session.refresh_token,
      nextPath
    );
    setUri(handoff);
  }, [nextPath, onSignedOut]);

  useEffect(() => {
    void prepare();
  }, [prepare]);

  const onNavigationStateChange = useCallback((nav: WebViewNavigation) => {
    const path = nav.url.replace(/^[^/]+\/\/[^/]+/, "");
    if (path.startsWith("/auth/login")) {
      onSignedOut?.();
    }
  }, [onSignedOut]);

  if (loadError) {
    return (
      <View className="flex-1 items-center justify-center bg-white px-6">
        <Text className="text-center text-sm text-slate-700">{loadError}</Text>
        <Pressable onPress={() => void prepare()} className="mt-4 rounded-xl bg-brand px-4 py-2.5">
          <Text className="text-sm font-semibold text-white">Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (!uri) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  return (
    <WebView
      source={{ uri }}
      sharedCookiesEnabled
      domStorageEnabled
      javaScriptEnabled
      startInLoadingState
      onNavigationStateChange={onNavigationStateChange}
      onError={() => setLoadError("Could not load the station dashboard.")}
      onHttpError={() => setLoadError("Could not load the station dashboard.")}
      style={{ flex: 1, backgroundColor: "#fff" }}
    />
  );
}