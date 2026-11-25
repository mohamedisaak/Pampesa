import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createClient } from "@/lib/supabase";

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: "Sign in", headerShown: false }} />
      <SafeAreaView className="flex-1 bg-slate-100">
        <View className="flex-1 justify-center px-6">
          <View className="mb-10">
            <Text className="text-3xl font-bold text-brand">Pampesa</Text>
            <Text className="mt-2 text-base text-slate-600">Sign in for attendants, supervisors, and managers</Text>
          </View>

          <View className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <Text className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">Email</Text>
            <TextInput
              className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-base"
              placeholder="you@station.co.ke"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Text className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">Password</Text>
            <TextInput
              className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-base"
              placeholder="••••••••"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}
            <Pressable
              className="items-center rounded-xl bg-brand py-4"
              onPress={signIn}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-lg font-semibold text-white">Sign in</Text>
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </>
  );
}