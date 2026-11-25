import type { TankInventoryRow } from "@/components/inventory/inventory-panel";
import { cn } from "@/lib/utils";

function fuelAccent(label: string): { fill: string; glow: string } {
  const lower = label.toLowerCase();
  if (lower.includes("diesel")) {
    return { fill: "#f59e0b", glow: "rgba(245, 158, 11, 0.35)" };
  }
  if (lower.includes("petrol") || lower.includes("gasoline") || lower.includes("pms")) {
    return { fill: "#3b82f6", glow: "rgba(59, 130, 246, 0.35)" };
  }
  return { fill: "#10b981", glow: "rgba(16, 185, 129, 0.35)" };
}

function formatLitres(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return n.toLocaleString("en-KE", { maximumFractionDigits: 0 });
}

function TankSvg({
  tankId,
  current,
  capacity,
  fuelLabel,
  tankNumber,
}: {
  tankId: string;
  current: number;
  capacity: number;
  fuelLabel: string;
  tankNumber: string;
}) {
  const pct = capacity > 0 ? Math.min(100, Math.max(0, (current / capacity) * 100)) : 0;
  const { fill, glow } = fuelAccent(fuelLabel);
  const uid = tankId.replace(/-/g, "");

  const innerH = 132;
  const fillH = (innerH * pct) / 100;
  const fillY = 28 + (innerH - fillH);

  return (
    <svg viewBox="0 0 140 200" className="h-[220px] w-full max-w-[140px]" role="img" aria-label={`Tank ${tankNumber} ${pct.toFixed(0)} percent full`}>
      <defs>
        <linearGradient id={`tank-liquid-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fill} stopOpacity="0.95" />
          <stop offset="100%" stopColor={fill} stopOpacity="0.65" />
        </linearGradient>
        <filter id={`tank-glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor={glow} />
        </filter>
      </defs>

      <ellipse cx="70" cy="172" rx="48" ry="10" fill="currentColor" className="text-muted/80" opacity="0.35" />

      <rect x="32" y="24" width="76" height="140" rx="14" fill="transparent" stroke="currentColor" className="text-border" strokeWidth="2" />
      <rect x="36" y="28" width="68" height="132" rx="10" fill="currentColor" className="text-muted" opacity="0.25" />

      {fillH > 0.5 ? (
        <rect
          x="38"
          y={fillY}
          width="64"
          height={fillH}
          rx="8"
          fill={`url(#tank-liquid-${uid})`}
          filter={`url(#tank-glow-${uid})`}
        />
      ) : null}

      {pct > 2 && pct < 98 ? (
        <ellipse cx="70" cy={fillY + 2} rx="28" ry="4" fill="white" opacity="0.2" />
      ) : null}

      <rect x="58" y="12" width="24" height="14" rx="4" fill="currentColor" className="text-muted" stroke="currentColor" strokeWidth="1.5" />

      <text x="70" y="98" textAnchor="middle" fill="currentColor" fontSize="13" fontWeight="600">
        {pct.toFixed(0)}%
      </text>
    </svg>
  );
}

export function TankStockVisual({ tanks }: { tanks: TankInventoryRow[] }) {
  if (tanks.length === 0) return null;

  return (
    <div
      className={cn(
        "grid gap-4",
        tanks.length === 1 ? "grid-cols-1 max-w-sm" : "grid-cols-1 sm:grid-cols-2"
      )}
    >
      {tanks.map((t) => {
        const current = Number(t.current_stock_litres);
        const capacity = Number(t.capacity_litres) || 0;
        const pct = capacity > 0 ? (current / capacity) * 100 : 0;

        return (
          <article
            key={t.id}
            className="flex flex-col items-center rounded-xl border border-border bg-card/60 p-4 shadow-sm"
          >
            <TankSvg
              tankId={t.id}
              current={current}
              capacity={capacity}
              fuelLabel={t.fuel_label}
              tankNumber={t.tank_number}
            />
            <div className="mt-2 w-full text-center">
              <p className="text-sm font-semibold text-foreground">
                Tank {t.tank_number}
              </p>
              <p className="text-xs text-muted-foreground">{t.fuel_label}</p>
              <p className="mt-2 text-lg font-semibold tabular-nums text-foreground">
                {formatLitres(t.current_stock_litres)} L
              </p>
              <p className="text-xs text-muted-foreground">
                of {formatLitres(t.capacity_litres)} L · {pct.toFixed(1)}% full
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}