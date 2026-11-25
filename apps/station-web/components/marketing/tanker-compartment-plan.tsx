const COMPARTMENTS = [
  { id: "01", liters: "8,000 L" },
  { id: "02", liters: "8,000 L" },
  { id: "03", liters: "8,000 L" },
  { id: "04", liters: "8,000 L" },
  { id: "05", liters: "8,000 L" },
] as const;

/** Dark-theme tanker rig — compartment plan (SVG). */
export function TankerCompartmentPlan() {
  return (
    <div className="overflow-hidden rounded-xl border border-[#F2F2EE]/25 bg-[#F2F2EE] shadow-sm">
      <div className="flex items-center justify-between border-b border-[#0D34D7]/15 px-4 py-2">
        <span className="font-mono text-[10px] tracking-[0.22em] text-[#0D34D7]/65">
          COMPARTMENT PLAN
        </span>
        <span className="font-mono text-[10px] tracking-[0.22em] text-brand">
          STANDARD RIG
        </span>
      </div>
      <div className="px-3 pb-4 pt-4 sm:px-4">
        <TankerRigSvg />
        <div className="mt-3 grid grid-cols-5 border border-[#0D34D7]/15 bg-white text-center font-mono text-xs">
          {COMPARTMENTS.map((c) => (
            <div key={c.id} className="border-r border-[#0D34D7]/15 px-1 py-3 last:border-r-0">
              <p className="text-[10px] font-medium text-[#FF8A1E]">{c.id}</p>
              <p className="mt-1 text-[11px] text-[#0D34D7]">{c.liters}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 font-mono text-[9px] leading-relaxed tracking-wide text-[#0D34D7]/65">
          RUN ONE GRADE OR SPLIT FIVE WAYS — EACH COMPARTMENT METERED AND SEALED SEPARATELY
        </p>
      </div>
    </div>
  );
}

function TankerRigSvg() {
  const tankY = 36;
  const segW = 58;
  const segStart = 68;

  return (
    <svg
      viewBox="0 0 440 118"
      className="h-auto w-full"
      role="img"
      aria-label="Five-compartment fuel tanker illustration"
    >
      <defs>
        <linearGradient id="tank-seg-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
        <linearGradient id="tank-seg-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id="cab-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF8A1E" />
          <stop offset="100%" stopColor="#E67410" />
        </linearGradient>
      </defs>

      {/* dimension line */}
      <g stroke="#94a3b8" strokeWidth="1" fill="none">
        <line x1={segStart} y1={14} x2={segStart + segW * 5 - 6} y2={14} />
        <line x1={segStart} y1={9} x2={segStart} y2={19} />
        <line x1={segStart + segW * 5 - 6} y1={9} x2={segStart + segW * 5 - 6} y2={19} />
      </g>
      <text
        x={segStart + (segW * 5) / 2 - 20}
        y={10}
        fill="#64748b"
        fontSize="9"
        fontFamily="ui-monospace, monospace"
      >
        5 × 8,000 L
      </text>

      {/* ground */}
      <rect x="0" y={96} width="440" height="10" fill="#e2e8f0" rx="1" />

      {/* cab */}
      <rect x="8" y={tankY + 4} width="48" height="44" fill="url(#cab-fill)" rx="3" />
      <rect x="14" y={tankY + 10} width="18" height="14" fill="#1e293b" rx="1" opacity="0.85" />
      <rect x="36" y={tankY + 10} width="14" height="14" fill="#1e293b" rx="1" opacity="0.85" />
      <rect x="8" y={tankY + 44} width="28" height="8" fill="#475569" rx="1" />

      {/* wheels cab */}
      <circle cx="22" cy={94} r="10" fill="#334155" />
      <circle cx="22" cy={94} r="5" fill="#475569" />

      {/* 5 tank segments */}
      {[0, 1, 2, 3, 4].map((i) => {
        const x = segStart + i * segW;
        const grad = i % 2 === 0 ? "url(#tank-seg-a)" : "url(#tank-seg-b)";
        return (
          <g key={i}>
            <rect
              x={x}
              y={tankY}
              width={segW - 6}
              height={50}
              rx="24"
              fill={grad}
              stroke="#64748b"
              strokeWidth="0.75"
            />
            <ellipse cx={x + (segW - 6) / 2} cy={tankY + 2} rx="8" ry="3" fill="#94a3b8" />
            <rect
              x={x + (segW - 6) / 2 - 1}
              y={tankY - 6}
              width="4"
              height="8"
              fill="#64748b"
              rx="1"
            />
            <circle cx={x + (segW - 6) / 2 + 12} cy={94} r="9" fill="#334155" />
            <circle cx={x + (segW - 6) / 2 + 12} cy={94} r="4.5" fill="#475569" />
          </g>
        );
      })}

      {/* chassis */}
      <rect x="54" y={tankY + 48} width="372" height="6" fill="#475569" rx="1" />
    </svg>
  );
}