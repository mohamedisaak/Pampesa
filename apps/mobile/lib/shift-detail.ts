import type { SupabaseClient } from "@supabase/supabase-js";
import type { ShiftReconcileResult } from "@/lib/reconcile-result";

function str(value: unknown, fallback = "0"): string {
  if (value == null || value === "") return fallback;
  return String(value);
}

export type ManagerShiftDetail = {
  shift: {
    id: string;
    shift_number: string;
    status: string;
    start_time: string;
    opening_m_pesa_balance: string | null;
    closing_m_pesa_balance: string | null;
    closing_cash_count: string | null;
  };
  employee_label: string;
  reconcile: ShiftReconcileResult | null;
  nozzles: Array<{ label: string; opening: string; closing: string | null }>;
  tillMovements: Array<{ kind: string; amount: string; note: string | null }>;
  creditSales: Array<{ customer: string; amount: string; litres: string }>;
  tankDips: Array<{ label: string; opening: string; closing: string | null }>;
};

const TILL_KIND_LABELS: Record<string, string> = {
  withdrawal: "Banking / withdrawal",
  fee: "M-Pesa fee",
  non_sales_receipt: "Added to till",
  debt_payment: "Debt paid (M-Pesa)",
  cash_debt_payment: "Debt paid (cash)",
};

export async function loadManagerShiftDetail(
  supabase: SupabaseClient,
  orgId: string,
  stationId: string,
  shiftId: string
): Promise<ManagerShiftDetail | null> {
  const { data: shift, error: shiftError } = await supabase
    .from("shifts")
    .select(
      "id, shift_number, status, start_time, employee_id, opening_m_pesa_balance, closing_m_pesa_balance, closing_cash_count"
    )
    .eq("id", shiftId)
    .eq("organisation_id", orgId)
    .eq("station_id", stationId)
    .maybeSingle();

  if (shiftError || !shift) return null;

  const [
    { data: employee },
    { data: reconciliation },
    { data: assignments },
    { data: nozzles },
    { data: tillMovements },
    { data: creditSales },
    { data: tankDips },
    { data: tanks },
  ] = await Promise.all([
    supabase
      .from("employees")
      .select("full_name, employee_number")
      .eq("id", shift.employee_id)
      .maybeSingle(),
    supabase
      .from("shift_reconciliations")
      .select(
        "id, outcome, total_litres, total_fuel_sales, mpesa_fuel_collections, withdrawals_total, fees_total, debt_payments_total, credit_sales, other_non_cash, expected_cash, actual_cash_count, cash_variance, flags"
      )
      .eq("shift_id", shiftId)
      .maybeSingle(),
    supabase
      .from("shift_nozzle_assignments")
      .select("nozzle_id, opening_reading, closing_reading")
      .eq("shift_id", shiftId),
    supabase.from("nozzles").select("id, nozzle_number").eq("station_id", stationId),
    supabase
      .from("shift_till_movements")
      .select("kind, amount, note")
      .eq("shift_id", shiftId)
      .order("created_at"),
    supabase
      .from("shift_credit_sales")
      .select("customer_label, amount, litres")
      .eq("shift_id", shiftId),
    supabase
      .from("shift_tank_dips")
      .select("tank_id, opening_dip, closing_dip")
      .eq("shift_id", shiftId),
    supabase.from("tanks").select("id, tank_number").eq("station_id", stationId),
  ]);

  const nozzleNum = new Map((nozzles ?? []).map((n) => [n.id, n.nozzle_number]));
  const tankNum = new Map((tanks ?? []).map((t) => [t.id, t.tank_number]));

  const employee_label = employee
    ? `${employee.full_name} (${employee.employee_number})`
    : "Attendant";

  let reconcile: ShiftReconcileResult | null = null;
  if (reconciliation) {
    const flags = Array.isArray(reconciliation.flags)
      ? reconciliation.flags.map((f) => String(f))
      : [];
    reconcile = {
      id: reconciliation.id,
      outcome: reconciliation.outcome,
      total_litres: reconciliation.total_litres != null ? str(reconciliation.total_litres) : null,
      total_fuel_sales:
        reconciliation.total_fuel_sales != null ? str(reconciliation.total_fuel_sales) : null,
      mpesa_fuel_collections:
        reconciliation.mpesa_fuel_collections != null
          ? str(reconciliation.mpesa_fuel_collections)
          : null,
      withdrawals_total: str(reconciliation.withdrawals_total),
      fees_total: str(reconciliation.fees_total),
      debt_payments_total: str(reconciliation.debt_payments_total),
      credit_sales: str(reconciliation.credit_sales),
      other_non_cash: str(reconciliation.other_non_cash),
      expected_cash: reconciliation.expected_cash != null ? str(reconciliation.expected_cash) : null,
      actual_cash_count:
        reconciliation.actual_cash_count != null ? str(reconciliation.actual_cash_count) : null,
      cash_variance:
        reconciliation.cash_variance != null ? str(reconciliation.cash_variance) : null,
      flags,
      tank_checks: [],
    };
  }

  return {
    shift: {
      id: shift.id,
      shift_number: shift.shift_number,
      status: shift.status,
      start_time: shift.start_time,
      opening_m_pesa_balance:
        shift.opening_m_pesa_balance != null ? str(shift.opening_m_pesa_balance) : null,
      closing_m_pesa_balance:
        shift.closing_m_pesa_balance != null ? str(shift.closing_m_pesa_balance) : null,
      closing_cash_count:
        shift.closing_cash_count != null ? str(shift.closing_cash_count) : null,
    },
    employee_label,
    reconcile,
    nozzles: (assignments ?? []).map((a) => ({
      label: `Nozzle ${nozzleNum.get(a.nozzle_id) ?? "?"}`,
      opening: str(a.opening_reading),
      closing: a.closing_reading != null ? str(a.closing_reading) : null,
    })),
    tillMovements: (tillMovements ?? []).map((m) => ({
      kind: TILL_KIND_LABELS[m.kind] ?? m.kind,
      amount: str(m.amount),
      note: m.note,
    })),
    creditSales: (creditSales ?? []).map((c) => ({
      customer: c.customer_label ?? "Customer",
      amount: str(c.amount),
      litres: str(c.litres),
    })),
    tankDips: (tankDips ?? []).map((d) => ({
      label: `Tank ${tankNum.get(d.tank_id) ?? "?"}`,
      opening: str(d.opening_dip),
      closing: d.closing_dip != null ? str(d.closing_dip) : null,
    })),
  };
}