import { PAMPESA_APP_NAME } from "@pampesa/shared-types";
import { cn } from "@/lib/utils";

type LogoProps = {
  className?: string;
  showTagline?: boolean;
};

export function Logo({ className, showTagline = false }: LogoProps) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-brand-foreground"
        aria-hidden
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M4 18h3v2H2v-4h2v2zm0-8h2V8H2v6h2v-2zm16 8h2v2h-5v-2h3zm0-8V8h3v6h-3v-2zM6 6h12l-2 12H8L6 6zm2 2l1.2 8h5.6L16 8H8z" />
        </svg>
      </div>
      <div>
        <p className="text-sm font-semibold tracking-[0.2em] text-foreground">
          {PAMPESA_APP_NAME.toUpperCase()}
        </p>
        {showTagline && (
          <p className="font-mono text-[10px] tracking-wider text-brand">
            SHIFT · METER · RECONCILE
          </p>
        )}
      </div>
    </div>
  );
}