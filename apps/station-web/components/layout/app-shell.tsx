import Link from "next/link";
import { Logo } from "@/components/marketing/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AppShellProps = {
  children: React.ReactNode;
  userEmail?: string | null;
  className?: string;
};

export function AppShell({ children, userEmail, className }: AppShellProps) {
  return (
    <div className="marketing-app min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
          <Link href="/dashboard">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            {userEmail && (
              <span className="hidden max-w-[200px] truncate text-xs text-muted-foreground sm:inline">
                {userEmail}
              </span>
            )}
            <form action="/auth/sign-out" method="post">
              <Button type="submit" variant="outline" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className={cn("mx-auto w-full max-w-6xl px-6 py-8", className)}>{children}</main>
    </div>
  );
}