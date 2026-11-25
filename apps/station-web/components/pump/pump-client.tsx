"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const PERIODS = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "All" },
  { id: "custom", label: "Custom" },
] as const;

export type PeriodId = (typeof PERIODS)[number]["id"];

export function PeriodPills({
  value,
  onChange,
  from,
  to,
  onFrom,
  onTo,
}: {
  value: PeriodId;
  onChange: (value: PeriodId) => void;
  from?: string;
  to?: string;
  onFrom?: (value: string) => void;
  onTo?: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-xl bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-slate-200">
        {PERIODS.map((period) => (
          <button
            key={period.id}
            type="button"
            onClick={() => onChange(period.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              value === period.id ? "bg-[#2f6fed] text-white" : "text-slate-600 hover:bg-slate-50"
            )}
          >
            {period.label}
          </button>
        ))}
      </div>
      {value === "custom" && onFrom && onTo ? (
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={from ?? ""}
            onChange={(e) => onFrom(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
          />
          <input
            type="date"
            value={to ?? ""}
            onChange={(e) => onTo(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
          />
        </div>
      ) : null}
    </div>
  );
}

export function usePeriod(today: string) {
  const [period, setPeriod] = useState<PeriodId>("today");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  return { period, setPeriod, from, setFrom, to, setTo };
}

export function inPeriod(
  date: string | null,
  period: PeriodId,
  today: string,
  from: string,
  to: string
): boolean {
  if (period === "all") return true;
  if (!date) return false;
  const day = date.slice(0, 10);
  if (period === "today") return day === today;
  if (period === "week") {
    const start = shiftIso(today, -6);
    return day >= start && day <= today;
  }
  if (period === "month") return day.slice(0, 7) === today.slice(0, 7);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return Boolean(from || to);
}

function shiftIso(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function PumpModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="text-sm text-slate-400 hover:text-slate-700">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
