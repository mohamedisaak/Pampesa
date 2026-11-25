"use client";

import { useEffect, useMemo, useState } from "react";
import { PAMPESA_APP_NAME } from "@pampesa/shared-types";

type FuelPumpMeterProps = {
  grade?: string;
  /** KES per litre for live sale total. */
  unitPrice?: number;
};

function formatLiters(n: number) {
  return n.toLocaleString("en-KE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function formatSaleKes(n: number) {
  return Math.round(n).toLocaleString("en-KE");
}

function formatPrice(n: number) {
  return n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function FuelPumpMeter({ grade = "PMS", unitPrice = 178.5 }: FuelPumpMeterProps) {
  const [liters, setLiters] = useState(842.6);
  const [flowing, setFlowing] = useState(true);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    const tick = () => {
      setFlowing(true);
      setLiters((prev) => {
        const step = 0.4 + Math.random() * 2.2;
        const next = prev + step;
        return next >= 2840 ? 120 + Math.random() * 80 : next;
      });
      const delay = 600 + Math.random() * 500;
      timeoutId = setTimeout(tick, delay);
    };

    timeoutId = setTimeout(tick, 400);
    return () => clearTimeout(timeoutId);
  }, []);

  const saleKes = useMemo(() => liters * unitPrice, [liters, unitPrice]);
  const displayLiters = formatLiters(liters);
  const displaySale = formatSaleKes(saleKes);
  const displayPrice = formatPrice(unitPrice);

  return (
    <div className="overflow-hidden rounded-xl border border-[#F2F2EE]/25 bg-[#F2F2EE] shadow-sm">
      <div className="flex items-center justify-between border-b border-[#0D34D7]/15 px-4 py-2">
        <span className="font-mono text-[10px] tracking-[0.22em] text-[#0D34D7]/65">
          FORECOURT DISPENSER
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[10px] text-brand">
          <span
            className={`h-1.5 w-1.5 rounded-full bg-brand ${flowing ? "animate-pulse-soft" : ""}`}
          />
          LIVE METER
        </span>
      </div>
      <div className="bg-gradient-to-b from-[#F2F2EE] to-white p-4 sm:p-5">
        <FuelDispenserSvg
          brand={PAMPESA_APP_NAME.toUpperCase()}
          grade={grade}
          liters={displayLiters}
          sale={displaySale}
          price={displayPrice}
        />
        <LiveReadoutBar liters={displayLiters} sale={displaySale} grade={grade} />
      </div>
    </div>
  );
}

function LiveReadoutBar({
  liters,
  sale,
  grade,
}: {
  liters: string;
  sale: string;
  grade: string;
}) {
  return (
    <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-[9px]">
      <div className="rounded border border-[#0D34D7]/15 bg-white px-2 py-2 text-center">
        <p className="tracking-wider text-[#0D34D7]/55">NOZZLE</p>
        <p className="text-[#FF8A1E]">N-02 · {grade}</p>
      </div>
      <div className="rounded border border-[#0D34D7]/15 bg-white px-2 py-2 text-center">
        <p className="tracking-wider text-[#0D34D7]/55">LITERS</p>
        <p className="tabular-nums text-[#0D34D7] transition-opacity duration-300">{liters}</p>
      </div>
      <div className="rounded border border-[#0D34D7]/15 bg-white px-2 py-2 text-center">
        <p className="tracking-wider text-[#0D34D7]/55">SALE KES</p>
        <p className="tabular-nums text-[#0D34D7] transition-opacity duration-300">{sale}</p>
      </div>
    </div>
  );
}

function FuelDispenserSvg({
  brand,
  grade,
  liters,
  sale,
  price,
}: {
  brand: string;
  grade: string;
  liters: string;
  sale: string;
  price: string;
}) {
  return (
    <svg
      viewBox="0 0 300 380"
      className="mx-auto h-auto w-full max-w-[240px]"
      role="img"
      aria-label="Fuel dispenser with live meter readings"
    >
      <defs>
        <linearGradient id="pump-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id="pump-panel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#e2e8f0" />
        </linearGradient>
        <linearGradient id="lcd-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="hsl(220 12% 16%)" />
          <stop offset="100%" stopColor="hsl(220 14% 10%)" />
        </linearGradient>
        <filter id="pump-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="6" floodOpacity="0.35" />
        </filter>
      </defs>

      {/* hoses — back */}
      <path
        d="M 52 200 Q 30 240 38 300"
        fill="none"
        stroke="#475569"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M 248 200 Q 270 240 262 300"
        fill="none"
        stroke="#475569"
        strokeWidth="10"
        strokeLinecap="round"
      />

      {/* main column */}
      <g filter="url(#pump-shadow)">
        <rect x="72" y="28" width="156" height="300" rx="4" fill="url(#pump-body)" />
        {/* top brand strip */}
        <rect x="72" y="28" width="156" height="36" fill="#FF8A1E" rx="4" />
        <rect x="72" y="52" width="156" height="12" fill="#E67410" />
        <text
          x="150"
          y="52"
          textAnchor="middle"
          fill="white"
          fontSize="13"
          fontWeight="700"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          letterSpacing="2"
        >
          {brand}
        </text>

        {/* meter head */}
        <rect x="82" y="78" width="136" height="88" fill="#334155" rx="2" />
        <text x="92" y="96" fill="#94a3b8" fontSize="8" fontFamily="ui-monospace, monospace">
          SALE
        </text>
        <text x="92" y="128" fill="#94a3b8" fontSize="8" fontFamily="ui-monospace, monospace">
          LITRE
        </text>
        <text x="92" y="160" fill="#94a3b8" fontSize="8" fontFamily="ui-monospace, monospace">
          PRICE
        </text>

        {/* LCD windows */}
        <rect x="118" y="84" width="92" height="22" fill="url(#lcd-bg)" rx="2" />
        <text
          x="214"
          y="100"
          textAnchor="end"
          fill="#10b981"
          fontSize="14"
          fontFamily="ui-monospace, monospace"
          className="tabular-nums"
        >
          {sale}
        </text>

        <rect x="118" y="112" width="92" height="22" fill="url(#lcd-bg)" rx="2" />
        <text
          x="214"
          y="128"
          textAnchor="end"
          fill="#10b981"
          fontSize="14"
          fontFamily="ui-monospace, monospace"
        >
          {liters}
        </text>

        <rect x="118" y="140" width="92" height="22" fill="url(#lcd-bg)" rx="2" />
        <text
          x="214"
          y="156"
          textAnchor="end"
          fill="#fbbf24"
          fontSize="14"
          fontFamily="ui-monospace, monospace"
        >
          {price}
        </text>

        {/* product badge */}
        <rect x="82" y="172" width="40" height="18" fill="#FF8A1E" rx="2" />
        <text
          x="102"
          y="184"
          textAnchor="middle"
          fill="white"
          fontSize="10"
          fontWeight="600"
          fontFamily="ui-monospace, monospace"
        >
          {grade}
        </text>

        {/* lower panel / logo area */}
        <rect x="82" y="198" width="136" height="118" fill="url(#pump-panel)" rx="2" />
        <path
          d="M 150 220 L 128 268 L 150 258 L 172 268 Z"
          fill="#FF8A1E"
          opacity="0.9"
        />
        <circle cx="150" cy="238" r="14" fill="none" stroke="#E67410" strokeWidth="2" />
        <text
          x="150"
          y="298"
          textAnchor="middle"
          fill="#E67410"
          fontSize="18"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          letterSpacing="1"
        >
          {brand.slice(0, 7)}
        </text>

        {/* safety marks */}
        <circle cx="195" cy="212" r="5" fill="hsl(0 70% 50%)" opacity="0.8" />
        <circle cx="208" cy="212" r="5" fill="hsl(0 70% 50%)" opacity="0.6" />
        <circle cx="221" cy="212" r="5" fill="hsl(0 70% 50%)" opacity="0.45" />
      </g>

      {/* nozzles */}
      <g>
        <rect x="28" y="288" width="36" height="14" fill="#FF8A1E" rx="3" />
        <rect x="32" y="270" width="28" height="22" fill="#E67410" rx="2" />
        <rect x="236" y="288" width="36" height="14" fill="#0D34D7" rx="3" />
        <rect x="240" y="270" width="28" height="22" fill="#0a2cb8" rx="2" />
      </g>

      {/* base */}
      <ellipse cx="150" cy="338" rx="72" ry="12" fill="#64748b" />
    </svg>
  );
}