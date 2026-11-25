import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function FormModal({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-slate-100" edges={["top", "left", "right"]}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={8}
        >
          <View className="items-center border-b border-slate-200 bg-white px-4 pb-3 pt-2">
            <View className="mb-3 h-1 w-10 rounded-full bg-slate-200" />
            <View className="w-full flex-row items-center justify-between">
              <Text className="text-lg font-bold text-slate-900">{title}</Text>
              <Pressable
                onPress={onClose}
                className="rounded-full bg-slate-100 px-3.5 py-1.5"
                hitSlop={8}
              >
                <Text className="text-sm font-semibold text-slate-600">Done</Text>
              </Pressable>
            </View>
          </View>
          <ScrollView
            className="flex-1 px-4 pt-4"
            contentContainerStyle={{ paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              className="rounded-2xl border border-slate-200 bg-white p-4"
              style={{
                shadowColor: "#0f172a",
                shadowOpacity: 0.05,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 2 },
                elevation: 1,
              }}
            >
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}