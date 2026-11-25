"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  FileText,
  Clock3,
  CreditCard,
  Droplets,
  Fuel,
  Gauge,
  Languages,
  LayoutDashboard,
  Package,
  Plus,
  Radio,
  Receipt,
  Settings,
  Shield,
  ShoppingCart,
  Tags,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { PAMPESA_APP_NAME } from "@pampesa/shared-types";
import { useDashboardNavContext } from "@/components/layout/dashboard-nav-context";
import { buildDashboardNav, type NavIcon, type NavSection } from "@/lib/dashboard-nav";
import { formatHeaderDate, initials } from "@/lib/format-money";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  sales: ClipboardList,
  book: BookOpen,
  customers: Users,
  suppliers: Truck,
  expenses: Receipt,
  shifts: Clock3,
  tanks: Droplets,
  machines: Fuel,
  nozzles: Gauge,
  products: Package,
  categories: Tags,
  purchases: ShoppingCart,
  pnl: TrendingUp,
  reports: FileText,
  team: Users,
  roles: Shield,
  subscription: CreditCard,
  settings: Settings,
  manual: BookMarked,
  help: CircleHelp,
};

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact || href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function StationNav({
  sections,
  pathname,
  className,
}: {
  sections: NavSection[];
  pathname: string;
  className?: string;
}) {
  return (
    <nav className={cn("flex flex-col", className)} aria-label="Station">
      {sections.map((section, index) => {
        const containsCurrent = section.links.some((link) => isActive(pathname, link.href, link.exact));
        return (
          <div key={section.id} className={index > 0 ? "mt-1.5 border-t border-white/15 pt-1.5" : ""}>
            {section.title ? (
              <p
                className={cn(
                  "mb-0.5 px-2.5 text-[9px] font-semibold uppercase tracking-[0.12em]",
                  containsCurrent ? "text-white/95" : "text-white/50"
                )}
              >
                {section.title}
              </p>
            ) : null}
            <ul className="space-y-px">
              {section.links.map((link) => {
                const Icon = ICONS[link.icon];
                const active = isActive(pathname, link.href, link.exact);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-8 items-center gap-2 rounded-md px-2.5 text-[12px] leading-none font-medium",
                        !active && "text-white/90 hover:bg-white/10 hover:text-white",
                        active && "bg-white font-semibold text-[#1d4ed8]"
                      )}
                    >
                      <Icon className={cn("h-3.5 w-3.5 shrink-0", active ? "text-[#f97316]" : "text-white/75")} />
                      <span className="truncate">{link.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function displayName(name?: string | null, email?: string | null) {
  if (name?.trim()) return name.trim();
  const local = email?.split("@")[0]?.replace(/[._-]+/g, " ").trim();
  if (!local) return "Account";
  return local.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function PumpShell({
  children,
  userEmail,
  userName,
}: {
  children: React.ReactNode;
  userEmail?: string | null;
  userName?: string | null;
}) {
  const pathname = usePathname();
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const nav = useDashboardNavContext();
  const sections = buildDashboardNav(nav);
  const name = displayName(userName, userEmail);
  const orgHref = nav.orgId ? `/dashboard/org/${nav.orgId}` : null;
  const stationHref =
    nav.orgId && nav.stationId ? `/dashboard/org/${nav.orgId}/stations/${nav.stationId}` : "/dashboard";
  const inStation = Boolean(nav.stationId);
  const orgLabel = nav.orgName?.trim() || "Organisation";
  const canSwitchOrg = (nav.orgMembershipCount ?? 0) > 1;
  const title = inStation
    ? nav.stationName || PAMPESA_APP_NAME
    : nav.orgName || PAMPESA_APP_NAME;
  const sidebarContext = inStation
    ? nav.stationName || nav.orgName || PAMPESA_APP_NAME
    : nav.orgName || PAMPESA_APP_NAME;

  useEffect(() => {
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (accountRef.current?.contains(event.target as Node)) return;
      setAccountOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  return (
    <div className="pump-app flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col bg-[#2f6fed] text-white md:flex">
        <Link href={stationHref} className="flex shrink-0 items-center gap-2 px-3 py-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f97316] text-white">
            <Fuel className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold leading-tight">{PAMPESA_APP_NAME}</span>
            <span className="block truncate text-[10px] text-white/75">{sidebarContext}</span>
          </span>
        </Link>
        {inStation && orgHref ? (
          <Link
            href={orgHref}
            className="mx-2.5 mb-1 flex shrink-0 items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-white/15"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{orgLabel}</span>
          </Link>
        ) : null}
        <StationNav
          sections={sections}
          pathname={pathname}
          className="pump-sidebar-nav min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-2 pt-0.5"
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 md:px-6">
          <div className="min-w-0 flex-1">
            {inStation && orgHref ? (
              <Link
                href={orgHref}
                className="mb-0.5 inline-flex max-w-full items-center gap-1 text-xs font-medium text-[#2f6fed] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{orgLabel}</span>
              </Link>
            ) : null}
            <p className="truncate text-base font-semibold text-slate-900">{title}</p>
            <p className="text-xs text-slate-400">
              {formatHeaderDate()}
              {inStation && nav.stationCode ? ` · ${nav.stationCode}` : null}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 sm:inline-flex">
              <Radio className="h-3.5 w-3.5" />
              Online
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 md:inline-flex">
              <Languages className="h-3.5 w-3.5" />
              English
            </span>
            {nav.stationId ? (
              <>
                <Link
                  href={`${stationHref}/nozzles`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#f97316] px-3 text-sm font-medium text-white hover:bg-[#ea580c]"
                >
                  <Gauge className="h-4 w-4" />
                  <span className="hidden sm:inline">Nozzle Record</span>
                </Link>
                <Link
                  href={`${stationHref}/sales`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2f6fed] px-3 text-sm font-medium text-white hover:bg-[#245fe0]"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">New sale</span>
                </Link>
              </>
            ) : null}
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                onClick={() => setAccountOpen((open) => !open)}
                className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-2"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                  {initials(name)}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block max-w-[120px] truncate text-sm font-medium leading-tight text-slate-900">
                    {name}
                  </span>
                  <span className="block text-[11px] text-slate-400">Account</span>
                </span>
                <ChevronDown
                  className={cn("h-4 w-4 text-slate-400 transition-transform", accountOpen && "rotate-180")}
                />
              </button>
              {accountOpen ? (
                <div
                  className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 text-sm shadow-lg"
                  role="menu"
                >
                  {userEmail ? <p className="truncate px-2 py-1 text-xs text-slate-400">{userEmail}</p> : null}
                  {inStation && orgHref ? (
                    <Link
                      href={orgHref}
                      role="menuitem"
                      className="block rounded-lg px-2 py-2 text-slate-700 hover:bg-slate-50"
                      onClick={() => setAccountOpen(false)}
                    >
                      {orgLabel} overview
                    </Link>
                  ) : null}
                  {canSwitchOrg ? (
                    <Link
                      href="/dashboard"
                      role="menuitem"
                      className="block rounded-lg px-2 py-2 text-slate-700 hover:bg-slate-50"
                      onClick={() => setAccountOpen(false)}
                    >
                      Switch business
                    </Link>
                  ) : null}
                  <form action="/auth/sign-out" method="post">
                    <button
                      type="submit"
                      role="menuitem"
                      className="block w-full rounded-lg px-2 py-2 text-left text-slate-700 hover:bg-slate-50"
                      onClick={() => setAccountOpen(false)}
                    >
                      Sign out
                    </button>
                  </form>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <div className="border-b border-[#245fdb] bg-[#2f6fed] px-3 py-2 md:hidden">
          <StationNav sections={sections} pathname={pathname} />
        </div>
        <main className="flex-1 px-4 py-5 md:px-6">{children}</main>
      </div>
    </div>
  );
}
