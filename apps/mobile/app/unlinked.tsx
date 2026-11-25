import { Stack, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createClient } from "@/lib/supabase";

export default function UnlinkedScreen() {
  const router = useRouter();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <>
      <Stack.Screen options={{ title: "Account", headerShown: false }} />
      <SafeAreaView className="flex-1 bg-slate-100 px-6">
        <View className="mt-16 rounded-2xl border border-slate-200 bg-white p-5">
          <Text className="text-xl font-bold text-brand">Pampesa</Text>
          <Text className="mt-3 text-base font-semibold text-slate-900">Account not set up yet</Text>
          <Text className="mt-2 text-sm leading-6 text-slate-600">
            Owners and managers use the station dashboard in this app once they belong to an organisation.
            Attendants need a mobile invite from their manager first.
          </Text>
          <Pressable onPress={() => void signOut()} className="mt-6 rounded-xl bg-brand py-3">
            <Text className="text-center text-sm font-semibold text-white">Sign out</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </>
  );
}