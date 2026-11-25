"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { fuelPriceSchema, litresSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pumpCard } from "@/components/pump/pump-ui";
import {
  StationMoneyLocationsPanel,
  type MoneyLocation,
} from "@/components/station/station-money-locations-panel";
import { createClient } from "@/lib/supabase/client";

type FuelProduct = { id: string; name: string; product_code: string };
type ExistingTank = {
  id: string;
  tank_number: string;
  capacity_litres: string;
  opening_stock_litres: string;
  fuel_product_id: string;
};

const tankSchema = z
  .object({
    tankNumber: z.string().trim().min(1, "Tank number is required"),
    fuelProductId: z.string().uuid("Choose a fuel product"),
    capacityLitres: litresSchema,
    openingStockLitres: litresSchema,
  })
  .refine((v) => Number(v.openingStockLitres) <= Number(v.capacityLitres), {
    message: "Opening litres cannot exceed capacity",
    path: ["openingStockLitres"],
  });

const debtSchema = z.object({
  supplierDebtKes: fuelPriceSchema.optional().or(z.literal("")),
  customerDebtKes: fuelPriceSchema.optional().or(z.literal("")),
});

type Machine = { id: string; machine_number: string; name: string | null };

type Props = {
  orgId: string;
  stationId: string;
  stationName: string;
  fuelProducts: FuelProduct[];
  tanks: ExistingTank[];
  machines?: Machine[];
  moneyLocations?: MoneyLocation[];
  moneyLocationsConfigured?: boolean;
};

export function StationOpeningWizard({
  orgId,
  stationId,
  stationName,
  fuelProducts,
  tanks: initialTanks,
  machines = [],
  moneyLocations = [],
  moneyLocationsConfigured = false,
}: Props) {
  const router = useRouter();
  const initialStep = (): "tanks" | "money" | "debt" => {
    if (initialTanks.length === 0) return "tanks";
    if (!moneyLocationsConfigured) return "money";
    return "debt";
  };
  const [step, setStep] = useState<"tanks" | "money" | "debt">(initialStep);
  const [moneySaved, setMoneySaved] = useState(moneyLocationsConfigured);
  const [tanks, setTanks] = useState(initialTanks);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tankForm = useForm<z.infer<typeof tankSchema>>({
    resolver: zodResolver(tankSchema),
    defaultValues: {
      tankNumber: String(tanks.length + 1),
      fuelProductId: fuelProducts[0]?.id ?? "",
      capacityLitres: "",
      openingStockLitres: "",
    },
  });

  const debtForm = useForm<z.infer<typeof debtSchema>>({
    resolver: zodResolver(debtSchema),
    defaultValues: { supplierDebtKes: "", customerDebtKes: "" },
  });

  async function addTank(values: z.infer<typeof tankSchema>) {
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("create_tank", {
      p_organisation_id: orgId,
      p_station_id: stationId,
      p_tank_number: values.tankNumber,
      p_fuel_product_id: values.fuelProductId,
      p_capacity_litres: Number(values.capacityLitres),
      p_opening_stock_litres: Number(values.openingStockLitres),
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setTanks((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        tank_number: values.tankNumber,
        capacity_litres: values.capacityLitres,
        opening_stock_litres: values.openingStockLitres,
        fuel_product_id: values.fuelProductId,
      },
    ]);
    tankForm.reset({
      tankNumber: String(tanks.length + 2),
      fuelProductId: values.fuelProductId,
      capacityLitres: "",
      openingStockLitres: "",
    });
  }

  async function finishSetup(values: z.infer<typeof debtSchema>) {
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("record_station_opening_balances", {
      p_organisation_id: orgId,
      p_station_id: stationId,
      p_supplier_debt_kes: values.supplierDebtKes ? Number(values.supplierDebtKes) : 0,
      p_customer_debt_kes: values.customerDebtKes ? Number(values.customerDebtKes) : 0,
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    router.push(`/dashboard/org/${orgId}/stations/${stationId}`);
    router.refresh();
  }

  const fuelLabel = (id: string) => fuelProducts.find((p) => p.id === id)?.name ?? "Fuel";

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className={pumpCard + " p-5"}>
        <h1 className="text-xl font-semibold text-slate-900">Welcome — {stationName}</h1>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          Enter the <strong>litres in each tank</strong> today so we know your fuel stock value. Record{" "}
          <strong>debt to your fuel suppliers</strong> and any <strong>customer credit</strong> you were already
          carrying. You will also register <strong>cash</strong>, <strong>M-Pesa tills</strong>, and <strong>bank
          accounts</strong> so shifts and transfers know where money sits.
        </p>
        <p className="mt-3 text-xs text-slate-500">
          Step {step === "tanks" ? "1" : step === "money" ? "2" : "3"} of 3 —{" "}
          {step === "tanks" ? "Tank stock" : step === "money" ? "Cash, M-Pesa & banks" : "Opening debt"}
        </p>
      </div>

      {step === "tanks" ? (
        <div className={pumpCard + " space-y-4 p-5"}>
          <h2 className="text-sm font-semibold text-slate-800">Tanks</h2>
          {tanks.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm">
              {tanks.map((t) => (
                <li key={t.id} className="flex justify-between gap-2 px-3 py-2">
                  <span>
                    Tank {t.tank_number} ({fuelLabel(t.fuel_product_id)})
                  </span>
                  <span className="text-slate-600">
                    {t.opening_stock_litres} L / {t.capacity_litres} L
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Add at least one tank to continue.</p>
          )}

          {fuelProducts.length === 0 ? (
            <p className="text-sm text-amber-800">No fuel products in the catalogue. Contact support if this is unexpected.</p>
          ) : (
            <form onSubmit={tankForm.handleSubmit(addTank)} className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Tank no.</label>
                  <Input {...tankForm.register("tankNumber")} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Product</label>
                  <select
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    {...tankForm.register("fuelProductId")}
                  >
                    {fuelProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Capacity (L)</label>
                  <Input {...tankForm.register("capacityLitres")} placeholder="e.g. 30800" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Opening dip (L)</label>
                  <Input {...tankForm.register("openingStockLitres")} placeholder="Litres in tank now" />
                </div>
              </div>
              <Button type="submit" variant="outline" disabled={busy}>
                Add tank
              </Button>
            </form>
          )}

          <Button
            type="button"
            className="w-full bg-brand text-white"
            disabled={tanks.length === 0}
            onClick={() => setStep("money")}
          >
            Continue to money setup
          </Button>
        </div>
      ) : step === "money" ? (
        <div className={pumpCard + " space-y-4 p-5"}>
          <h2 className="text-sm font-semibold text-slate-800">Where you keep money</h2>
          <StationMoneyLocationsPanel
            orgId={orgId}
            stationId={stationId}
            locations={moneyLocations}
            machines={machines}
            mode="setup"
            onSetupSaved={() => {
              setMoneySaved(true);
              setStep("debt");
            }}
          />
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep("tanks")}>
              Back
            </Button>
            <Button
              type="button"
              className="flex-1 bg-brand text-white"
              disabled={!moneySaved}
              onClick={() => setStep("debt")}
            >
              Continue to debt
            </Button>
          </div>
        </div>
      ) : (
        <div className={pumpCard + " space-y-4 p-5"}>
          <h2 className="text-sm font-semibold text-slate-800">Opening debt (optional)</h2>
          <p className="text-sm text-slate-600">
            <strong>Supplier debt</strong> is owed to the companies you buy fuel from (shown on Profit). Customer credit is
            for reference only.
          </p>
          <form onSubmit={debtForm.handleSubmit(finishSetup)} className="flex flex-col gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Fuel supplier debt (KES)</label>
              <Input {...debtForm.register("supplierDebtKes")} placeholder="0" inputMode="decimal" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Customer credit debt (KES)</label>
              <Input {...debtForm.register("customerDebtKes")} placeholder="0" inputMode="decimal" />
            </div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your tanks</h3>
            <ul className="text-sm text-slate-600">
              {tanks.map((t) => (
                <li key={t.id}>
                  Tank {t.tank_number}: {t.opening_stock_litres} L ({fuelLabel(t.fuel_product_id)})
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setStep("money")}>
                Back
              </Button>
              <Button type="submit" className="flex-1 bg-brand text-white" disabled={busy}>
                Finish setup
              </Button>
            </div>
          </form>
        </div>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}