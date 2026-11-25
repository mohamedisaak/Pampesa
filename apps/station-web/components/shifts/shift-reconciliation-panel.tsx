"use client";

import { useState } from "react";
import { fuelPriceSchema, litresSchema, moneySchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export type TankCheckSnapshot = {
  tank_id: string;
  tank_number: string;
  fuel_product_id: string;
  opening_dip: string;
  closing_dip: string | null;
  movements_delta: string;
  nozzle_litres: string;
  expected_closing: string;
  variance_litres: string | null;
};

export type ReconciliationSnapshot = {
  outcome: string;
  total_litres: string | null;
  total_fuel_sales: string | null;
  mpesa_fuel_collections: string | null;
  withdrawals_total: string | null;
  fees_total: string | null;
  debt_payments_total: string | null;
  credit_sales: string | null;
  other_non_cash: string | null;
  expected_cash: string | null;
  actual_cash_count: string | null;
  cash_variance: string | null;
  flags: string[] | null;
  tank_checks?: TankCheckSnapshot[] | null;
};

export type StationTankOption = {
  id: string;
  tank_number: string;
  fuel_label: string;
  current_stock_litres: string;
};

export type ShiftTankDipRow = {
  tank_id: string;
  opening_dip: string;
  closing_dip: string | null;
};

export type TillMovementRow = {
  id: string;
  shift_id: string;
  kind: string;
  amount: string;
  note: string | null;
};

export type CreditSaleRow = {
  id: string;
  shift_id: string;
  amount: string;
  litres: string;
  customer_label: string | null;
};

export type CreditCustomerOption = {
  id: string;
  name: string;
  customer_number: string;
};

export type FuelProductOption = {
  id: string;
  label: string;
};

type Assignment = {
  id: string;
  nozzleLabel: string;
  openingReading: string;
  closingReading: string | null;
};

const FLAG_LABELS: Record<string, string> = {
  missing_closing_reading: "Enter the closing meter reading for every nozzle.",
  missing_price_boundary: "A fuel price changed during this shift. Enter the meter reading at the change.",
  missing_selling_price: "Set a selling price for this fuel before calculating.",
  missing_mpesa_closing: "Enter the closing M-Pesa balance.",
  missing_cash_count: "Enter the cash counted.",
  missing_tank_closing_dip: "Enter the closing dip reading for each tank.",
  tank_variance: "Physical dip does not match expected stock (see tank checks).",
};

const MOVEMENT_KINDS = [
  { value: "withdrawal", label: "Banking / withdrawal" },
  { value: "fee", label: "M-Pesa fee" },
  { value: "non_sales_receipt", label: "Money added to the till" },
  { value: "debt_payment", label: "Old debt paid by M-Pesa" },
  { value: "cash_debt_payment", label: "Old debt paid by Cash" },
] as const;

const selectClassName =
  "h-10 rounded-md border border-input bg-muted/40 px-3 text-sm text-foreground";

function ReconciliationSummary({
  outcome,
  varianceLabel,
  result,
}: {
  outcome: string | undefined;
  varianceLabel: string;
  result: ReconciliationSnapshot;
}) {
  const outcomeClass =
    outcome === "shortage"
      ? "text-red-400"
      : outcome === "surplus"
        ? "text-emerald-400"
        : outcome === "balanced"
          ? "text-brand"
          : "text-foreground";

  const varianceNum = result.cash_variance != null ? Number(result.cash_variance) : null;
  const varianceClass =
    varianceNum != null && varianceNum < 0
      ? "text-red-400"
      : varianceNum != null && varianceNum > 0
        ? "text-emerald-400"
        : "text-foreground";

  const rows: { label: string; value: string }[] = [
    { label: "Fuel sold", value: `${result.total_fuel_sales ?? "—"} KES` },
    { label: "Litres", value: `${result.total_litres ?? "—"}` },
    { label: "M-Pesa collected", value: `${result.mpesa_fuel_collections ?? "—"} KES` },
    { label: "Credit given", value: `${result.credit_sales ?? "0.00"} KES` },
    { label: "Cash expected", value: `${result.expected_cash ?? "—"} KES` },
    { label: "Cash counted", value: `${result.actual_cash_count ?? "—"} KES` },
    { label: "Variance", value: `${result.cash_variance ?? "—"} KES` },
  ];

  return (
    <div className="rounded-lg border border-border bg-card p-4 text-sm shadow-sm">
      <p className={cn("text-base font-semibold tracking-tight", outcomeClass)}>{varianceLabel}</p>
      <dl className="mt-3 divide-y divide-border">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-2 gap-3 py-2 first:pt-0 last:pb-0"
          >
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd
              className={cn(
                "text-right font-mono text-sm font-medium tabular-nums",
                row.label === "Variance" ? varianceClass : "text-foreground"
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {(result.tank_checks ?? []).length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="font-medium text-foreground">Tank checks</p>
          <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
            {(result.tank_checks ?? []).map((check) => (
              <li key={check.tank_id} className="rounded-md bg-muted/30 px-2 py-1.5 text-foreground">
                Tank {check.tank_number}: expected {check.expected_closing} L
                {check.closing_dip != null ? ` · dip ${check.closing_dip} L` : ""}
                {check.variance_litres != null ? ` · variance ${check.variance_litres} L` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(result.flags ?? []).length > 0 && (
        <ul className="mt-3 list-disc space-y-1 border-t border-border pt-3 pl-4 text-xs text-amber-400">
          {(result.flags ?? []).map((flag) => (
            <li key={flag}>{FLAG_LABELS[flag] ?? flag}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function asSnapshot(value: unknown): ReconciliationSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const tankChecks = raw.tank_checks;
  return {
    ...(raw as ReconciliationSnapshot),
    tank_checks: Array.isArray(tankChecks) ? (tankChecks as TankCheckSnapshot[]) : null,
  };
}

export function ShiftReconciliationPanel({
  orgId,
  shiftId,
  status,
  allowShiftEntry,
  allowShiftReview,
  assignments,
  movements,
  credits,
  creditCustomers,
  fuelProducts,
  creditCustomersReady,
  stationTanks,
  tankDips,
  inventoryReady,
  initialResult,
  onError,
  onChanged,
}: {
  orgId: string;
  shiftId: string;
  status: string;
  allowShiftEntry: boolean;
  allowShiftReview: boolean;
  assignments: Assignment[];
  movements: TillMovementRow[];
  credits: CreditSaleRow[];
  creditCustomers: CreditCustomerOption[];
  fuelProducts: FuelProductOption[];
  creditCustomersReady: boolean;
  stationTanks: StationTankOption[];
  tankDips: ShiftTankDipRow[];
  inventoryReady: boolean;
  initialResult: ReconciliationSnapshot | null;
  onError: (message: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const incoming = JSON.stringify(initialResult);
  const [seen, setSeen] = useState(incoming);
  const [result, setResult] = useState<ReconciliationSnapshot | null>(initialResult);
  if (seen !== incoming) {
    setSeen(incoming);
    setResult(initialResult);
  }
  const [busy, setBusy] = useState(false);
  const [closingMpesa, setClosingMpesa] = useState("");
  const [cashCount, setCashCount] = useState("");
  const [movementKind, setMovementKind] = useState<(typeof MOVEMENT_KINDS)[number]["value"]>("withdrawal");
  const [movementAmount, setMovementAmount] = useState("");
  const [creditLitres, setCreditLitres] = useState("");
  const [creditCustomerId, setCreditCustomerId] = useState(creditCustomers[0]?.id ?? "");
  const [creditFuelProductId, setCreditFuelProductId] = useState(fuelProducts[0]?.id ?? "");
  const [otherAmount, setOtherAmount] = useState("");
  const [otherMethod, setOtherMethod] = useState("");

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    onError(null);
    try {
      await action();
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  const editable = allowShiftEntry && (status === "open" || status === "reopened");
  const outcome = result?.outcome;
  const varianceLabel =
    outcome === "shortage" ? "Shortage" : outcome === "surplus" ? "Surplus" : outcome === "balanced" ? "Shift balanced" : "Not ready";

  return (
    <div className="mt-4 space-y-3 border-t pt-4">
      <p className="text-sm font-medium">Close and reconcile</p>
      <p className="text-xs text-muted-foreground">
        Official fuel, M-Pesa, and cash totals are calculated on the server from these readings.
      </p>

      {!editable && !allowShiftReview ? null : !editable && assignments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No nozzle assignments recorded yet.</p>
      ) : !editable ? (
        <ul className="space-y-2">
          {assignments.map((assignment) => (
            <li key={assignment.id} className="text-sm text-foreground">
              {assignment.nozzleLabel}: opening {assignment.openingReading} L
              {assignment.closingReading != null ? ` · closing ${assignment.closingReading} L` : " · closing pending"}
            </li>
          ))}
        </ul>
      ) : assignments.length === 0 ? (
        <p className="text-sm text-muted-foreground">Assign nozzles before closing this shift.</p>
      ) : (
        <ul className="space-y-2">
          {assignments.map((assignment) => (
            <ClosingRow
              key={`${assignment.id}-${assignment.closingReading ?? "open"}`}
              orgId={orgId}
              assignment={assignment}
              disabled={busy}
              onError={onError}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}

      {editable && (
      <>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          placeholder="Closing M-Pesa balance"
          value={closingMpesa}
          onChange={(e) => setClosingMpesa(e.target.value)}
        />
        <Input
          placeholder="Cash counted"
          value={cashCount}
          onChange={(e) => setCashCount(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          className="sm:col-span-2"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const mpesa = moneySchema.safeParse(closingMpesa.trim());
              const cash = moneySchema.safeParse(cashCount.trim());
              if (!mpesa.success || !cash.success) {
                onError("Enter the closing M-Pesa balance and the cash counted.");
                return;
              }
              const supabase = createClient();
              const { error } = await supabase.rpc("set_shift_closing_balances", {
                p_organisation_id: orgId,
                p_shift_id: shiftId,
                p_closing_m_pesa_balance: Number(mpesa.data),
                p_actual_cash_count: Number(cash.data),
              });
              if (error) onError(error.message);
              else {
                setClosingMpesa("");
                setCashCount("");
              }
            })
          }
        >
          Save M-Pesa and cash
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
        <select
          className={selectClassName}
          value={movementKind}
          onChange={(e) => setMovementKind(e.target.value as typeof movementKind)}
        >
          {MOVEMENT_KINDS.map((kind) => (
            <option key={kind.value} value={kind.value}>
              {kind.label}
            </option>
          ))}
        </select>
        <Input
          placeholder="Amount"
          value={movementAmount}
          onChange={(e) => setMovementAmount(e.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const amount = moneySchema.safeParse(movementAmount.trim());
              if (!amount.success) {
                onError("Enter a till amount.");
                return;
              }
              const supabase = createClient();
              const { error } = await supabase.rpc("record_till_movement", {
                p_organisation_id: orgId,
                p_shift_id: shiftId,
                p_kind: movementKind,
                p_amount: Number(amount.data),
              });
              if (error) onError(error.message);
              else setMovementAmount("");
            })
          }
        >
          Add
        </Button>
      </div>
      {movements.length > 0 && (
        <ul className="space-y-1 text-sm text-foreground">
          {movements.map((movement) => (
            <li key={movement.id} className="flex items-center justify-between gap-2">
              <span>
                {MOVEMENT_KINDS.find((k) => k.value === movement.kind)?.label ?? movement.kind}:{" "}
                {movement.amount} KES
              </span>
              <button
                type="button"
                className="text-xs text-red-400 underline"
                onClick={() =>
                  run(async () => {
                    const supabase = createClient();
                    const { error } = await supabase.rpc("delete_shift_till_movement", {
                      p_organisation_id: orgId,
                      p_movement_id: movement.id,
                    });
                    if (error) onError(error.message);
                  })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">Credit given (approved customer)</p>
        {!creditCustomersReady ? (
          <p className="text-xs text-amber-400">Apply Phase 5 migration to record credit against customers.</p>
        ) : creditCustomers.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No approved credit customers. Add and approve customers under Credit customers on the organisation
            page.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
            <select
              className={selectClassName}
              value={creditCustomerId}
              onChange={(e) => setCreditCustomerId(e.target.value)}
            >
              {creditCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.customer_number})
                </option>
              ))}
            </select>
            <select
              className={selectClassName}
              value={creditFuelProductId}
              onChange={(e) => setCreditFuelProductId(e.target.value)}
            >
              {fuelProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <Input placeholder="Litres" value={creditLitres} onChange={(e) => setCreditLitres(e.target.value)} />
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const litres = litresSchema.safeParse(creditLitres.trim());
                  if (!litres.success || !creditCustomerId || !creditFuelProductId) {
                    onError("Pick customer, fuel, and litres.");
                    return;
                  }
                  const supabase = createClient();
                  const { error } = await supabase.rpc("record_customer_credit_sale", {
                    p_organisation_id: orgId,
                    p_shift_id: shiftId,
                    p_customer_id: creditCustomerId,
                    p_fuel_product_id: creditFuelProductId,
                    p_litres: Number(litres.data),
                  });
                  if (error) onError(error.message);
                  else setCreditLitres("");
                })
              }
            >
              Add
            </Button>
          </div>
        )}
      </div>
      {credits.length > 0 && (
        <ul className="text-sm text-foreground">
          {credits.map((credit) => (
            <li key={credit.id}>
              Credit {credit.customer_label ? `${credit.customer_label}: ` : ""}
              {credit.amount} KES ({credit.litres} L)
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
        <Input placeholder="Other payment name" value={otherMethod} onChange={(e) => setOtherMethod(e.target.value)} />
        <Input placeholder="Amount" value={otherAmount} onChange={(e) => setOtherAmount(e.target.value)} />
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const amount = moneySchema.safeParse(otherAmount.trim());
              if (!amount.success || otherMethod.trim().length < 2) {
                onError("Name the other payment and enter the amount.");
                return;
              }
              const supabase = createClient();
              const { error } = await supabase.rpc("record_shift_other_payment", {
                p_organisation_id: orgId,
                p_shift_id: shiftId,
                p_amount: Number(amount.data),
                p_method: otherMethod.trim(),
              });
              if (error) onError(error.message);
              else {
                setOtherAmount("");
                setOtherMethod("");
              }
            })
          }
        >
          Add
        </Button>
      </div>

      {inventoryReady && stationTanks.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Tank dip readings (optional)</p>
          <p className="text-xs text-muted-foreground">
            Opening and closing dips plus deliveries from Inventory are used to check tank variance when you
            calculate.
          </p>
          <ul className="space-y-2">
            {stationTanks.map((tank) => (
              <TankDipRow
                key={tank.id}
                orgId={orgId}
                shiftId={shiftId}
                tank={tank}
                initial={tankDips.find((d) => d.tank_id === tank.id) ?? null}
                disabled={busy}
                onError={onError}
                onChanged={onChanged}
              />
            ))}
          </ul>
        </div>
      )}
      </>
      )}

      <div className="flex flex-wrap gap-2">
        {editable && (
          <>
            <Button
              type="button"
              className="bg-brand text-white"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const supabase = createClient();
                  const { data, error } = await supabase.rpc("reconcile_shift", {
                    p_organisation_id: orgId,
                    p_shift_id: shiftId,
                  });
                  if (error) {
                    onError(error.message);
                    return;
                  }
                  setResult(asSnapshot(data));
                })
              }
            >
              Calculate shift
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const supabase = createClient();
                  const { error } = await supabase.rpc("submit_shift", {
                    p_organisation_id: orgId,
                    p_shift_id: shiftId,
                  });
                  if (error) onError(error.message);
                })
              }
            >
              Submit
            </Button>
          </>
        )}
        {allowShiftReview && status === "submitted" && (
          <Button
            type="button"
            className="bg-brand text-white"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const supabase = createClient();
                const { error } = await supabase.rpc("approve_shift", {
                  p_organisation_id: orgId,
                  p_shift_id: shiftId,
                });
                if (error) onError(error.message);
              })
            }
          >
            Approve
          </Button>
        )}
        {allowShiftReview && status === "approved" && (
          <Button
            type="button"
            className="bg-brand text-white"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const supabase = createClient();
                const { error } = await supabase.rpc("lock_shift", {
                  p_organisation_id: orgId,
                  p_shift_id: shiftId,
                });
                if (error) onError(error.message);
              })
            }
          >
            Lock and update tanks
          </Button>
        )}
        {allowShiftReview && (status === "approved" || status === "locked") && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const supabase = createClient();
                const { error } = await supabase.rpc("reopen_shift", {
                  p_organisation_id: orgId,
                  p_shift_id: shiftId,
                });
                if (error) onError(error.message);
              })
            }
          >
            Reopen
          </Button>
        )}
      </div>

      {result && (
        <ReconciliationSummary outcome={outcome} varianceLabel={varianceLabel} result={result} />
      )}
    </div>
  );
}

function TankDipRow({
  orgId,
  shiftId,
  tank,
  initial,
  disabled,
  onError,
  onChanged,
}: {
  orgId: string;
  shiftId: string;
  tank: StationTankOption;
  initial: ShiftTankDipRow | null;
  disabled: boolean;
  onError: (message: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const defaultOpening = initial?.opening_dip ?? tank.current_stock_litres;
  const [opening, setOpening] = useState(defaultOpening);
  const [closing, setClosing] = useState(initial?.closing_dip ?? "");

  return (
    <li className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_6rem_6rem_auto]">
      <span className="text-sm">
        Tank {tank.tank_number} ({tank.fuel_label})
      </span>
      <Input placeholder="Open dip" value={opening} onChange={(e) => setOpening(e.target.value)} disabled={disabled} />
      <Input placeholder="Close dip" value={closing} onChange={(e) => setClosing(e.target.value)} disabled={disabled} />
      <Button
        type="button"
        size="default"
        variant="outline"
        disabled={disabled}
        onClick={async () => {
          const openParsed = litresSchema.safeParse(opening.trim());
          if (!openParsed.success) {
            onError("Enter a valid opening dip.");
            return;
          }
          const closeTrim = closing.trim();
          const closeParsed = closeTrim ? litresSchema.safeParse(closeTrim) : null;
          if (closeTrim && !closeParsed?.success) {
            onError("Closing dip must be a valid litre reading.");
            return;
          }
          onError(null);
          const supabase = createClient();
          const { error } = await supabase.rpc("record_shift_tank_dip", {
            p_organisation_id: orgId,
            p_shift_id: shiftId,
            p_tank_id: tank.id,
            p_opening_dip: Number(openParsed.data),
            p_closing_dip: closeParsed?.success ? Number(closeParsed.data) : undefined,
          });
          if (error) onError(error.message);
          else await onChanged();
        }}
      >
        Save
      </Button>
    </li>
  );
}

function ClosingRow({
  orgId,
  assignment,
  disabled,
  onError,
  onChanged,
}: {
  orgId: string;
  assignment: Assignment;
  disabled: boolean;
  onError: (message: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const [closing, setClosing] = useState(assignment.closingReading ?? "");
  const [boundary, setBoundary] = useState("");
  const [firstPrice, setFirstPrice] = useState("");
  const [secondPrice, setSecondPrice] = useState("");
  const [split, setSplit] = useState(false);

  return (
    <li className="space-y-2 rounded-md border p-2">
      <p className="text-sm">
        {assignment.nozzleLabel} — opening {assignment.openingReading}
        {assignment.closingReading ? ` · closing ${assignment.closingReading}` : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        <Input className="w-32" placeholder="Closing L" value={closing} onChange={(e) => setClosing(e.target.value)} />
        <Button
          type="button"
          size="default"
          variant="outline"
          disabled={disabled}
          onClick={async () => {
            onError(null);
            const reading = litresSchema.safeParse(closing.trim());
            if (!reading.success) {
              onError("Enter the closing meter reading.");
              return;
            }
            const supabase = createClient();
            const { error } = await supabase.rpc("record_assignment_closing", {
              p_organisation_id: orgId,
              p_assignment_id: assignment.id,
              p_closing_reading: Number(reading.data),
            });
            if (error) onError(error.message);
            else await onChanged();
          }}
        >
          Save closing
        </Button>
        <button type="button" className="text-xs text-brand underline" onClick={() => setSplit((v) => !v)}>
          {split ? "Hide price change" : "Price changed"}
        </button>
      </div>
      {split && (
        <div className="grid gap-2 sm:grid-cols-3">
          <Input placeholder="Reading at price change" value={boundary} onChange={(e) => setBoundary(e.target.value)} />
          <Input placeholder="First price" value={firstPrice} onChange={(e) => setFirstPrice(e.target.value)} />
          <Input placeholder="Second price" value={secondPrice} onChange={(e) => setSecondPrice(e.target.value)} />
          <Button
            type="button"
            variant="outline"
            className="sm:col-span-3"
            disabled={disabled}
            onClick={async () => {
              onError(null);
              const boundaryReading = litresSchema.safeParse(boundary.trim());
              const closeReading = litresSchema.safeParse(closing.trim());
              const priceA = fuelPriceSchema.safeParse(firstPrice.trim());
              const priceB = fuelPriceSchema.safeParse(secondPrice.trim());
              if (!boundaryReading.success || !closeReading.success || !priceA.success || !priceB.success) {
                onError("Enter both prices, the boundary reading, and the closing reading.");
                return;
              }
              const supabase = createClient();
              const { error } = await supabase.rpc("record_meter_segments", {
                p_organisation_id: orgId,
                p_assignment_id: assignment.id,
                p_segments: [
                  {
                    opening: assignment.openingReading,
                    closing: boundaryReading.data,
                    price: priceA.data,
                  },
                  {
                    opening: boundaryReading.data,
                    closing: closeReading.data,
                    price: priceB.data,
                  },
                ],
              });
              if (error) onError(error.message);
              else await onChanged();
            }}
          >
            Save price boundary
          </Button>
        </div>
      )}
    </li>
  );
}
