import { Text, View } from "react-native";
import { formatLitres } from "@/lib/format-money";

const ORANGE_FILL = "#f97316";
const ORANGE_DEEP = "#ea580c";
const ORANGE_GLOW = "#fdba74";

type GaugeProps = {
  stockLitres: number;
  capacityLitres: number;
  compact?: boolean;
};

function fillPercent(stock: number, capacity: number): number {
  if (!Number.isFinite(capacity) || capacity <= 0) return 0;
  const raw = (stock / capacity) * 100;
  return Math.min(100, Math.max(0, raw));
}

function TankSilhouette({
  percent,
  pctLabel,
  compact,
}: {
  percent: number;
  pctLabel: string;
  compact?: boolean;
}) {
  const h = compact ? 64 : 76;
  const w = compact ? 44 : 52;
  return (
    <View
      className="relative overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-100"
      style={{ height: h, width: w }}
      accessibilityLabel={`Tank ${pctLabel} full`}
    >
      <View className="absolute left-1/2 top-0 z-10 h-2 w-5 -translate-x-1/2 rounded-b-sm bg-slate-300" />
      <View
        className="absolute bottom-0 left-0 right-0"
        style={{
          height: `${percent}%`,
          backgroundColor: ORANGE_FILL,
        }}
      >
        <View
          className="absolute left-0 right-0 top-0 h-1"
          style={{ backgroundColor: ORANGE_GLOW, opacity: 0.65 }}
        />
        <View
          className="absolute bottom-2 left-2 right-2 rounded-full"
          style={{ height: 6, backgroundColor: ORANGE_DEEP, opacity: 0.35 }}
        />
      </View>
      {percent > 18 ? (
        <View className="absolute bottom-0 left-0 right-0 items-center pb-2">
          <Text
            className="text-[10px] font-bold text-white"
            style={{ textShadowColor: "rgba(0,0,0,0.25)", textShadowRadius: 2 }}
          >
            {pctLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function TankLevelGauge({ stockLitres, capacityLitres, compact }: GaugeProps) {
  const percent = fillPercent(stockLitres, capacityLitres);
  const pctLabel = `${Math.round(percent)}%`;

  if (compact) {
    return (
      <View className="items-center">
        <TankSilhouette percent={percent} pctLabel={pctLabel} compact />
        <Text className="mt-2 text-base font-bold text-orange-600">{pctLabel}</Text>
        <Text className="text-sm font-semibold text-slate-900">{formatLitres(stockLitres)}</Text>
        <Text className="text-center text-[10px] leading-4 text-slate-500">
          of {formatLitres(capacityLitres)}
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-row items-center gap-3">
      <TankSilhouette percent={percent} pctLabel={pctLabel} />
      <View className="min-w-0 flex-1">
        <Text className="text-lg font-bold text-orange-600">{pctLabel}</Text>
        <Text className="mt-0.5 text-sm font-semibold text-slate-900">{formatLitres(stockLitres)}</Text>
        <Text className="text-xs text-slate-500">of {formatLitres(capacityLitres)} capacity</Text>
      </View>
    </View>
  );
}

export function TankLevelTile({
  label,
  stockLitres,
  capacityLitres,
}: {
  label: string;
  stockLitres: number;
  capacityLitres: number;
}) {
  return (
    <View className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
      <Text className="mb-2 text-center text-xs font-bold text-slate-900" numberOfLines={2}>
        {label}
      </Text>
      <TankLevelGauge stockLitres={stockLitres} capacityLitres={capacityLitres} compact />
    </View>
  );
}

export function TankLevelGrid({
  tanks,
}: {
  tanks: Array<{ id: string; label: string; stockLitres: number; capacityLitres: number }>;
}) {
  const tileWidth = tanks.length === 1 ? "100%" : "48%";
  return (
    <View className="flex-row flex-wrap" style={{ gap: 10 }}>
      {tanks.map((t) => (
        <View key={t.id} style={{ width: tileWidth }}>
          <TankLevelTile label={t.label} stockLitres={t.stockLitres} capacityLitres={t.capacityLitres} />
        </View>
      ))}
    </View>
  );
}