import { Stack } from "expo-router";

export default function ReportsStackLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="hub" />
      <Stack.Screen name="profit" />
      <Stack.Screen name="statements/index" />
      <Stack.Screen name="statements/[customerId]" />
    </Stack>
  );
}