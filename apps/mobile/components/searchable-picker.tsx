import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";

export type PickerOption = {
  id: string;
  title: string;
  subtitle?: string;
  searchText?: string;
};

type Props = {
  label: string;
  placeholder?: string;
  options: PickerOption[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
};

export function SearchablePicker({ label, placeholder, options, value, onChange, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((o) => o.id === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const haystack = o.searchText ?? `${o.title} ${o.subtitle ?? ""}`;
      return haystack.toLowerCase().includes(q);
    });
  }, [options, query]);

  return (
    <View className="mb-3">
      <Text className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</Text>
      <Pressable
        disabled={disabled}
        onPress={() => {
          setQuery("");
          setOpen(true);
        }}
        className={`rounded-xl border border-slate-200 bg-white px-4 py-3.5 ${disabled ? "opacity-50" : ""}`}
        style={{
          shadowColor: "#0f172a",
          shadowOpacity: 0.04,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 1 },
          elevation: 1,
        }}
      >
        {selected ? (
          <>
            <Text className="text-base font-medium text-slate-900">{selected.title}</Text>
            {selected.subtitle ? <Text className="mt-0.5 text-xs text-slate-500">{selected.subtitle}</Text> : null}
          </>
        ) : (
          <Text className="text-base text-slate-400">{placeholder ?? "Select…"}</Text>
        )}
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View className="flex-1 bg-slate-100 pt-12">
          <View className="px-4 pb-2">
            <Text className="text-lg font-semibold text-slate-900">{label}</Text>
            <TextInput
              className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900"
              placeholder="Search name or number…"
              placeholderTextColor="#94a3b8"
              value={query}
              onChangeText={setQuery}
              autoFocus
              clearButtonMode="while-editing"
            />
          </View>
          <ScrollView className="flex-1 px-4" keyboardShouldPersistTaps="handled">
            {filtered.length === 0 ? (
              <Text className="py-8 text-center text-sm text-slate-500">No matches</Text>
            ) : (
              filtered.map((o) => (
                <Pressable
                  key={o.id}
                  onPress={() => {
                    onChange(o.id);
                    setOpen(false);
                  }}
                  className={`mb-2 rounded-xl border px-4 py-3 ${value === o.id ? "border-brand bg-brand/10" : "border-slate-200 bg-white"}`}
                >
                  <Text className={`text-base ${value === o.id ? "font-semibold text-brand" : "text-slate-900"}`}>
                    {o.title}
                  </Text>
                  {o.subtitle ? <Text className="mt-0.5 text-xs text-slate-500">{o.subtitle}</Text> : null}
                </Pressable>
              ))
            )}
          </ScrollView>
          <View className="border-t border-slate-200 bg-white px-4 py-3">
            <Pressable onPress={() => setOpen(false)} className="items-center rounded-xl bg-slate-200 py-3">
              <Text className="font-semibold text-slate-800">Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}