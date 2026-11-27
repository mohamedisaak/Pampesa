import Link from "next/link";
import { redirect } from "next/navigation";
import { PAMPESA_APP_NAME } from "@pampesa/shared-types";
import { FuelPumpMeter } from "@/components/marketing/fuel-pump-meter";
import { SiteHeader } from "@/components/marketing/site-header";
import { TankerCompartmentPlan } from "@/components/marketing/tanker-compartment-plan";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

const STATS = [
  { label: "24/7 shift desk", value: "Always on" },
  { label: "Multi-station", value: "One org" },
  { label: "M-Pesa matched", value: "Per shift" },
] as const;

const FEATURES = [
  {
    id: "operations",
    title: "Shift operations",
    body: "Open and close shifts with nozzle readings, cash drops, and handover checks — built for busy forecourts.",
  },
  {
    id: "reconciliation",
    title: "Reconciliation",
    body: "Match pump liters, till totals, and M-Pesa STK receipts before you lock the day.",
  },
  {
    id: "platform",
    title: "Multi-station control",
    body: "Organisations, stations, credit customers, inventory, and reports — without spreadsheets.",
  },
] as const;

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="marketing-landing min-h-screen">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgb(255_138_30/0.22),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgb(242_242_238/0.06),transparent_50%)]" />
      <SiteHeader />

      <section className="relative mx-auto max-w-6xl px-6 pb-20 pt-12 lg:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div>
            <p className="font-mono text-[11px] tracking-[0.28em] text-brand">
              KENYA · EPRA-READY OPS
            </p>
            <h1 className="mt-4 text-balance text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              We keep the{" "}
              <span className="text-brand">pumps metered.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {PAMPESA_APP_NAME} is fuel station management for owners and managers —
              shifts, inventory, credit, expenses, and reconciliation across every nozzle
              and every till.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/auth/sign-up">
                <Button size="lg" className="w-full min-w-[200px] tracking-wide sm:w-auto">
                  START FREE SETUP
                </Button>
              </Link>
              <Link href="/auth/login">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full min-w-[200px] border-[#F2F2EE]/35 bg-transparent tracking-wide text-[#F2F2EE] hover:bg-[#F2F2EE]/10 sm:w-auto"
                >
                  STAFF LOGIN
                </Button>
              </Link>
            </div>
            <dl className="mt-12 grid grid-cols-1 gap-6 border-t border-[#F2F2EE]/15 pt-8 sm:grid-cols-3">
              {STATS.map((stat) => (
                <div key={stat.label}>
                  <dt className="font-mono text-[10px] tracking-[0.2em] text-muted-foreground">
                    {stat.label.toUpperCase()}
                  </dt>
                  <dd className="mt-1 text-sm font-medium">{stat.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative space-y-4">
            <div
              className="glow-brand absolute -inset-4 -z-10 rounded-2xl bg-brand/10 blur-3xl"
              aria-hidden
            />
            <TankerCompartmentPlan />
            <FuelPumpMeter grade="AGO" unitPrice={163.2} />
          </div>
        </div>
      </section>

      <section className="border-t border-[#F2F2EE]/15 bg-[#0a2cb8]/40">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <p className="font-mono text-[10px] tracking-[0.25em] text-brand">WHAT WE RUN</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Your flow — from tanker to till
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <article
                key={feature.id}
                id={feature.id}
                className="rounded-lg border border-[#F2F2EE]/20 bg-[#F2F2EE] p-6 text-[#0D34D7] transition-colors hover:border-[#FF8A1E]/60"
              >
                <h3 className="font-semibold text-[#FF8A1E]">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#0D34D7]/80">
                  {feature.body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[#F2F2EE]/15">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 py-14 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-semibold">Ready to run tighter shifts?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Create an organisation, add stations, and invite your team.
            </p>
          </div>
          <Link href="/auth/sign-up">
            <Button size="lg">Create account</Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-[#F2F2EE]/15">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-[#F2F2EE]/65">
          <span>© {new Date().getFullYear()} {PAMPESA_APP_NAME}</span>
          <Link href="/privacy" className="hover:text-[#F2F2EE]">
            Privacy policy
          </Link>
        </div>
      </footer>
    </div>
  );
}