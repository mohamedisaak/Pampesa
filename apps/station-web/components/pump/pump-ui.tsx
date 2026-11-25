import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const pumpCard =
  "rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

export function PumpPage({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle ? <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function BlueLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2f6fed] px-3 text-sm font-medium text-white hover:bg-[#245fe0]"
    >
      {children}
    </Link>
  );
}

export function OrangeLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#f97316] px-3 text-sm font-medium text-white hover:bg-[#ea580c]"
    >
      {children}
    </Link>
  );
}

export function GhostLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
    >
      {children}
    </Link>
  );
}

export function StatCard({
  icon,
  iconClass,
  value,
  label,
  hint,
}: {
  icon: ReactNode;
  iconClass: string;
  value: string;
  label: string;
  hint?: string;
}) {
  return (
    <div className={cn(pumpCard, "px-4 py-3.5")}>
      <div className={cn("mb-3 grid h-9 w-9 place-items-center rounded-xl", iconClass)}>{icon}</div>
      <p className="text-xl font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800">{label}</p>
      {hint ? <p className="text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
      <div className="mb-3 text-slate-300">{icon}</div>
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {hint ? <p className="mt-1 text-sm text-slate-400">{hint}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#2f6fed] focus:ring-2 focus:ring-[#2f6fed]/20"
    />
  );
}

export function MoneyPill({ amount, tone }: { amount: string; tone: "red" | "green" | "muted" }) {
  const color =
    tone === "red" ? "text-red-500" : tone === "green" ? "text-emerald-600" : "text-slate-400";
  return <span className={cn("text-sm font-semibold", color)}>{amount}</span>;
}
