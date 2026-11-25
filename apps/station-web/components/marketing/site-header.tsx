import Link from "next/link";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";

const NAV = [
  { href: "#platform", label: "Platform" },
  { href: "#operations", label: "Operations" },
  { href: "#reconciliation", label: "Reconciliation" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-[#F2F2EE]/15 bg-[#0D34D7]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-6">
        <Link href="/" className="shrink-0">
          <Logo showTagline />
        </Link>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-xs font-medium tracking-[0.18em] text-[#F2F2EE]/75 transition-colors hover:text-[#F2F2EE]"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/auth/login" className="hidden sm:block">
            <Button
              variant="outline"
              size="sm"
              className="tracking-wide border-[#F2F2EE]/35 bg-transparent text-[#F2F2EE] hover:bg-[#F2F2EE]/10"
            >
              STAFF LOGIN
            </Button>
          </Link>
          <Link href="/auth/sign-up">
            <Button size="sm" className="tracking-wide">
              GET STARTED
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}