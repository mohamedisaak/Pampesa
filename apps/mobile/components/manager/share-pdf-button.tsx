import { useState } from "react";
import { Pressable, Text } from "react-native";
import { shareReportPdf } from "@/lib/reports/pdf";

type Props = {
  label?: string;
  fileName: string;
  buildHtml: () => string;
};

export function SharePdfButton({ label = "Share PDF", fileName, buildHtml }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPress() {
    setBusy(true);
    setError(null);
    try {
      await shareReportPdf(buildHtml(), fileName);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create PDF");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Pressable
        onPress={() => void onPress()}
        disabled={busy}
        className="rounded-xl bg-brand px-3 py-2"
        style={{ opacity: busy ? 0.6 : 1 }}
      >
        <Text className="text-sm font-semibold text-white">{busy ? "…" : label}</Text>
      </Pressable>
      {error ? <Text className="mt-1 text-xs text-red-600">{error}</Text> : null}
    </>
  );
}