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

export type ShiftReconcileResult = {
  id: string;
  outcome: string;
  total_litres: string | null;
  total_fuel_sales: string | null;
  mpesa_fuel_collections: string | null;
  withdrawals_total: string;
  fees_total: string;
  debt_payments_total: string;
  credit_sales: string;
  other_non_cash: string;
  expected_cash: string | null;
  actual_cash_count: string | null;
  cash_variance: string | null;
  flags: string[];
  tank_checks: TankCheckSnapshot[];
};

export const RECONCILE_FLAG_LABELS: Record<string, string> = {
  missing_closing_reading: "Enter closing meter readings on every nozzle.",
  missing_price_boundary: "Fuel price changed during the shift — add a meter reading at the change.",
  missing_selling_price: "Selling price missing for a fuel product.",
  missing_mpesa_closing: "Enter closing M-Pesa on the Till tab.",
  missing_cash_count: "Enter cash counted on the Till tab.",
  missing_tank_closing_dip: "Closing tank dip not recorded (supervisor may need this).",
  tank_variance: "Tank dip does not match expected stock.",
};

function asString(v: unknown): string | null {
  if (v == null) return null;
  return String(v);
}

export function parseReconcileResult(data: unknown): ShiftReconcileResult | null {
  if (!data || typeof data !== "object") return null;
  const raw = data as Record<string, unknown>;
  const flagsRaw = raw.flags;
  let flags: string[] = [];
  if (Array.isArray(flagsRaw)) {
    flags = flagsRaw.map((f) => String(f));
  }
  const tankRaw = raw.tank_checks;
  const tank_checks = Array.isArray(tankRaw) ? (tankRaw as TankCheckSnapshot[]) : [];

  const id = asString(raw.id);
  const outcome = asString(raw.outcome);
  if (!id || !outcome) return null;

  return {
    id,
    outcome,
    total_litres: asString(raw.total_litres),
    total_fuel_sales: asString(raw.total_fuel_sales),
    mpesa_fuel_collections: asString(raw.mpesa_fuel_collections),
    withdrawals_total: asString(raw.withdrawals_total) ?? "0",
    fees_total: asString(raw.fees_total) ?? "0",
    debt_payments_total: asString(raw.debt_payments_total) ?? "0",
    credit_sales: asString(raw.credit_sales) ?? "0",
    other_non_cash: asString(raw.other_non_cash) ?? "0",
    expected_cash: asString(raw.expected_cash),
    actual_cash_count: asString(raw.actual_cash_count),
    cash_variance: asString(raw.cash_variance),
    flags,
    tank_checks,
  };
}

export function reconcileOutcomeHeadline(result: ShiftReconcileResult): string {
  const v = result.cash_variance != null ? Number(result.cash_variance) : null;
  switch (result.outcome) {
    case "balanced":
      return "Balanced — your cash matches expected.";
    case "shortage":
      return v != null ? `Cash shortage of ${Math.abs(v).toFixed(2)} KES` : "Cash shortage";
    case "surplus":
      return v != null ? `Cash over by ${v.toFixed(2)} KES` : "Cash surplus";
    default:
      return "Incomplete — fix the items below before you submit.";
  }
}