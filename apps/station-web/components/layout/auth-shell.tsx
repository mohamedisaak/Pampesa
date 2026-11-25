import Link from "next/link";
import { FuelPumpMeter } from "@/components/marketing/fuel-pump-meter";
import { Logo } from "@/components/marketing/logo";
import { TankerCompartmentPlan } from "@/components/marketing/tanker-compartment-plan";

type AuthShellProps = {
  children: React.ReactNode;
  title: string;
  description?: string;
};

export function AuthShell({ children, title, description }: AuthShellProps) {
  return (
    <div className="marketing-landing relative min-h-screen">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgb(255_138_30/0.18),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgb(242_242_238/0.06),transparent_50%)]" />
      <div className="relative mx-auto grid min-h-screen max-w-6xl lg:grid-cols-2 lg:gap-10 lg:px-8 lg:py-12">
        <div className="hidden flex-col justify-between p-8 lg:flex">
          <Link href="/">
            <Logo showTagline />
          </Link>
          <div className="space-y-6">
            <div>
              <p className="font-mono text-[10px] tracking-[0.25em] text-[#FF8A1E]">
                KENYA · PETROL STATIONS
              </p>
              <h1 className="mt-3 text-balance text-4xl font-bold leading-tight tracking-tight text-[#F2F2EE]">
                Metered pumps.
                <span className="block text-[#FF8A1E]">Honest shifts.</span>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[#F2F2EE]/80">
                Open a shift, record nozzle readings, reconcile cash and M-Pesa, and close with
                confidence — across one site or many.
              </p>
            </div>
            <TankerCompartmentPlan />
            <FuelPumpMeter />
          </div>
          <p className="font-mono text-[10px] text-[#F2F2EE]/60">
            © {new Date().getFullYear()} Pampesa Station
          </p>
        </div>
        <div className="flex flex-col justify-center p-6 sm:p-10">
          <div className="mb-8 lg:hidden">
            <Link href="/">
              <Logo showTagline />
            </Link>
          </div>
          <div className="auth-form-card mx-auto w-full max-w-md rounded-xl border border-[#F2F2EE]/25 p-6 shadow-lg sm:p-8">
            <h2 className="text-xl font-semibold">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}