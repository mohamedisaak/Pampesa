"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavSection } from "@/lib/dashboard-nav";
import { cn } from "@/lib/utils";

type DashboardSidebarProps = {
  sections: NavSection[];
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard";
  }
  if (pathname === href) {
    return true;
  }
  // Station setup: exact page only (shifts/inventory have their own nav items).
  if (/\/stations\/[^/]+$/.test(href)) {
    return false;
  }
  return pathname.startsWith(`${href}/`);
}

export function DashboardSidebar({ sections }: DashboardSidebarProps) {
  const pathname = usePathname();

  return (
    <nav
      className="flex w-full flex-col gap-6 lg:w-56 lg:shrink-0"
      aria-label="Dashboard"
    >
      {sections.map((section) => (
        <div key={section.id}>
          <p className="mb-2 font-mono text-[10px] font-medium tracking-[0.2em] text-muted-foreground">
            {(section.title ?? "Menu").toUpperCase()}
          </p>
          <ul className="space-y-0.5">
            {section.links.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <li key={`${section.id}-${link.href}`}>
                  <Link
                    href={link.href}
                    className={cn(
                      "block rounded-md border px-3 py-2 text-sm transition-colors",
                      active
                        ? "border-brand/50 bg-brand/10 text-foreground"
                        : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/40 hover:text-foreground"
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="font-medium leading-snug">{link.label}</span>
                    {link.description && (
                      <span className="mt-0.5 block font-mono text-[10px] tracking-wide text-muted-foreground">
                        {link.description}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}