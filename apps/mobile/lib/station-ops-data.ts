import type { SupabaseClient } from "@supabase/supabase-js";
import { formatLitres, nairobiToday } from "@/lib/format-money";

function num(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export type ManagerShiftRow = {
  id: string;
  shift_number: string;
  status: string;
  start_time: string;
  employee_label: string;
};

export type ManagerReconciliationRow = {
  shift_id: string;
  outcome: string | null;
  total_fuel_sales: number;
  cash_variance: number;
};

export type ManagerTankRow = {
  id: string;
  label: string;
  stockLitres: number;
  capacityLitres: number;
};

export type ManagerMachineRow = {
  id: string;
  name: string;
  nozzles: Array<{ id: string; label: string; reading: number | null }>;
};

export type ManagerExpenseRow = {
  id: string;
  title: string;
  amount: number;
  expense_date: string;
  status: string;
};

export type ManagerPurchaseRow = {
  id: string;
  date: string;
  tankLabel: string;
  litres: number;
  reference: string | null;
};

export type ManagerCustomerRow = {
  id: string;
  name: string;
  customer_number: string;
  credit_status: string;
  balance: number;
};

export type ManagerCategoryRow = { id: string; name: string };
export type ManagerSupplierRow = { id: string; name: string; is_fuel_supplier: boolean };
export type ManagerFuelProductRow = { id: string; label: string; sellingPrice: number | null };
export type ManagerOpenShiftRow = { id: string; shift_number: string; employee_label: string };

export type ManagerDailySummary = {
  sales: number;
  cash: number;
  credit: number;
  litres: number;
  expenses: number;
  purchases: number;
  supplierDebt: number;
  customerDebt: number;
  profit: number;
  stockValue: number;
};

export type ManagerStationOps = {
  station: { id: string; name: string; station_code: string };
  today: string;
  daily: ManagerDailySummary;
  shifts: ManagerShiftRow[];
  submittedShifts: ManagerShiftRow[];
  reconciliations: ManagerReconciliationRow[];
  tanks: ManagerTankRow[];
  machines: ManagerMachineRow[];
  expenses: ManagerExpenseRow[];
  purchases: ManagerPurchaseRow[];
  customers: ManagerCustomerRow[];
  expenseCategories: ManagerCategoryRow[];
  suppliers: ManagerSupplierRow[];
  fuelProducts: ManagerFuelProductRow[];
  openShifts: ManagerOpenShiftRow[];
  error: string | null;
};

export async function loadManagerStationOps(
  supabase: SupabaseClient,
  orgId: string,
  stationId: string
): Promise<ManagerStationOps | null> {
  const { data: station, error: stationError } = await supabase
    .from("stations")
    .select(
      "id, name, station_code, opening_supplier_debt_kes, opening_customer_debt_kes"
    )
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();

  if (stationError || !station) return null;

  const today = nairobiToday();

  const [
    { data: shifts },
    { data: employees },
    { data: tanks },
    { data: machines },
    { data: nozzles },
    { data: fuelProducts },
    { data: nozzleReadings },
    { data: expenses },
    { data: movements },
    { data: customers },
    { data: balances },
    { data: reconciliations },
    { data: expenseCategories },
    { data: suppliers },
    { data: stationFuelPrices },
  ] = await Promise.all([
    supabase
      .from("shifts")
      .select("id, shift_number, employee_id, status, start_time")
      .eq("station_id", stationId)
      .in("status", ["open", "reopened", "submitted", "approved", "locked"])
      .order("start_time", { ascending: false })
      .limit(40),
    supabase
      .from("employee_station_assignments")
      .select("employee_id, employees ( id, full_name, employee_number )")
      .eq("station_id", stationId),
    supabase
      .from("tanks")
      .select("id, tank_number, fuel_product_id, capacity_litres, current_stock_litres")
      .eq("station_id", stationId)
      .order("tank_number"),
    supabase.from("machines").select("id, name, machine_number").eq("station_id", stationId).order("machine_number"),
    supabase
      .from("nozzles")
      .select("id, machine_id, nozzle_number, fuel_product_id, current_tank_id")
      .eq("station_id", stationId),
    supabase.from("fuel_products").select("id, name, product_code").eq("active", true),
    supabase
      .from("shift_nozzle_assignments")
      .select("nozzle_id, opening_reading, closing_reading")
      .eq("station_id", stationId),
    supabase
      .from("expenses")
      .select("id, title, amount, expense_date, status, supplier_id")
      .eq("organisation_id", orgId)
      .eq("station_id", stationId)
      .order("expense_date", { ascending: false })
      .limit(30),
    supabase
      .from("tank_movements")
      .select("id, tank_id, kind, litres_delta, delivery_reference, created_at")
      .eq("station_id", stationId)
      .eq("kind", "delivery")
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("customers")
      .select("id, name, customer_number, credit_status")
      .eq("organisation_id", orgId)
      .order("name")
      .limit(50),
    supabase.from("customer_balances").select("customer_id, balance").eq("organisation_id", orgId),
    supabase
      .from("shift_reconciliations")
      .select("shift_id, outcome, total_fuel_sales, cash_variance")
      .eq("station_id", stationId),
    supabase.from("expense_categories").select("id, name").eq("organisation_id", orgId).order("name"),
    supabase
      .from("suppliers")
      .select("id, name, is_fuel_supplier, active")
      .eq("organisation_id", orgId)
      .eq("active", true)
      .order("name"),
    supabase
      .from("station_fuel_products")
      .select(
        "fuel_product_id, current_selling_price, current_purchase_price, fuel_products ( name, product_code )"
      )
      .eq("station_id", stationId)
      .eq("active", true),
  ]);

  const employeeName = new Map<string, string>();
  for (const row of employees ?? []) {
    const raw = row.employees;
    const emp = Array.isArray(raw) ? raw[0] : raw;
    if (emp && typeof emp === "object" && "id" in emp) {
      const e = emp as { id: string; full_name: string; employee_number: string };
      employeeName.set(e.id, `${e.full_name} (${e.employee_number})`);
    }
  }

  const fuelName = new Map(
    (fuelProducts ?? []).map((p) => [p.id, `${p.name} (${p.product_code})`] as const)
  );
  const fuelShortName = new Map((fuelProducts ?? []).map((p) => [p.id, p.name] as const));
  const tankById = new Map((tanks ?? []).map((t) => [t.id, t]));

  const readingByNozzle = new Map<string, number>();
  for (const row of nozzleReadings ?? []) {
    const value = num(row.closing_reading ?? row.opening_reading);
    const prev = readingByNozzle.get(row.nozzle_id) ?? 0;
    if (value >= prev) readingByNozzle.set(row.nozzle_id, value);
  }

  const shiftRows: ManagerShiftRow[] = (shifts ?? []).map((s) => ({
    id: s.id,
    shift_number: s.shift_number,
    status: s.status,
    start_time: s.start_time,
    employee_label: employeeName.get(s.employee_id) ?? "Attendant",
  }));

  const submittedShifts = shiftRows.filter((s) => s.status === "submitted");

  const tankRows: ManagerTankRow[] = (tanks ?? []).map((t) => {
    const fuel = fuelShortName.get(t.fuel_product_id) ?? "Fuel";
    return {
      id: t.id,
      label: `Tank ${t.tank_number} (${fuel})`,
      stockLitres: num(t.current_stock_litres),
      capacityLitres: num(t.capacity_litres),
    };
  });

  const machineRows: ManagerMachineRow[] = (machines ?? []).map((m) => {
    const linked = (nozzles ?? []).filter((n) => n.machine_id === m.id);
    return {
      id: m.id,
      name: m.name?.trim() || `Machine ${m.machine_number}`,
      nozzles: linked.map((n) => {
        const fuel = (n.fuel_product_id && fuelName.get(n.fuel_product_id)) || "Fuel";
        return {
          id: n.id,
          label: `Nozzle ${n.nozzle_number} (${fuel})`,
          reading: readingByNozzle.get(n.id) ?? null,
        };
      }),
    };
  });

  const balanceByCustomer = new Map(
    (balances ?? []).map((b) => [b.customer_id, num(b.balance)])
  );

  const purchaseRows: ManagerPurchaseRow[] = (movements ?? []).map((m) => {
    const tank = tankById.get(m.tank_id);
    const fuel = tank ? fuelName.get(tank.fuel_product_id) ?? "Fuel" : "Tank";
    return {
      id: m.id,
      date: m.created_at.slice(0, 10),
      tankLabel: tank ? `Tank ${tank.tank_number} · ${fuel}` : fuel,
      litres: num(m.litres_delta),
      reference: m.delivery_reference,
    };
  });

  let daily: ManagerDailySummary = {
    sales: 0,
    cash: 0,
    credit: 0,
    litres: 0,
    expenses: 0,
    purchases: 0,
    supplierDebt: 0,
    customerDebt: 0,
    profit: 0,
    stockValue: 0,
  };

  try {
    const { data: report } = await supabase.rpc("org_operations_report", {
      p_organisation_id: orgId,
      p_date_from: today,
      p_date_to: today,
      p_station_id: stationId,
      p_intent: "view",
    });
    if (report && typeof report === "object") {
      const r = report as {
        sales?: {
          total_fuel_sales?: unknown;
          credit_sales?: unknown;
          total_litres?: unknown;
          mpesa_fuel?: unknown;
        };
        inventory?: { delivery_litres?: unknown };
        expenses_by_category?: Array<{ paid_amount?: unknown }>;
      };
      const sales = num(r.sales?.total_fuel_sales);
      const credit = num(r.sales?.credit_sales);
      daily = {
        ...daily,
        sales,
        cash: Math.max(0, sales - credit),
        credit,
        litres: num(r.sales?.total_litres),
        expenses: (r.expenses_by_category ?? []).reduce((sum, row) => sum + num(row.paid_amount), 0),
        purchases: num(r.inventory?.delivery_litres),
      };
    }
  } catch {
    /* fall back to row sums below */
  }

  if (daily.expenses === 0) {
    daily.expenses = (expenses ?? [])
      .filter((e) => e.expense_date === today)
      .reduce((sum, e) => sum + num(e.amount), 0);
  }
  if (daily.purchases === 0) {
    daily.purchases = purchaseRows
      .filter((p) => p.date === today)
      .reduce((sum, p) => sum + p.litres, 0);
  }

  const openingSupplier = num(
    (station as { opening_supplier_debt_kes?: unknown }).opening_supplier_debt_kes
  );
  const openingCustomer = num(
    (station as { opening_customer_debt_kes?: unknown }).opening_customer_debt_kes
  );
  const receivable = (balances ?? []).reduce((sum, b) => sum + Math.max(0, num(b.balance)), 0);
  const fuelSupplierIds = new Set(
    (suppliers ?? []).filter((s) => s.is_fuel_supplier).map((s) => s.id)
  );
  const unpaidFuelSupplier = (expenses ?? [])
    .filter(
      (e) =>
        e.supplier_id &&
        fuelSupplierIds.has(e.supplier_id) &&
        (e.status === "pending" || e.status === "approved")
    )
    .reduce((sum, e) => sum + num(e.amount), 0);
  const supplierDebt = openingSupplier + unpaidFuelSupplier;
  const customerDebt = receivable + openingCustomer;

  const pricedFuels = (stationFuelPrices ?? []).map((row) => ({
    sellPrice: num(row.current_selling_price),
    buyPrice: row.current_purchase_price != null ? num(row.current_purchase_price) : null,
  }));
  const avgBuy =
    pricedFuels.filter((p) => p.buyPrice != null).reduce((s, p) => s + (p.buyPrice ?? 0), 0) /
      Math.max(1, pricedFuels.filter((p) => p.buyPrice != null).length) || 0;
  const avgMargin =
    pricedFuels
      .filter((p) => p.sellPrice != null && p.buyPrice != null)
      .reduce((s, p) => s + ((p.sellPrice ?? 0) - (p.buyPrice ?? 0)), 0) /
      Math.max(
        1,
        pricedFuels.filter((p) => p.sellPrice != null && p.buyPrice != null).length
      ) || 0;
  const litres = daily.litres;
  const grossFuel =
    litres > 0 && avgBuy > 0 && daily.sales > 0
      ? daily.sales - litres * avgBuy
      : litres * avgMargin;

  const buyByProduct = new Map(
    (stationFuelPrices ?? []).map((row) => [
      row.fuel_product_id as string,
      num(row.current_purchase_price),
    ])
  );
  const stockValue = (tanks ?? []).reduce((sum, t) => {
    const buy = buyByProduct.get(t.fuel_product_id) ?? 0;
    return sum + num(t.current_stock_litres) * buy;
  }, 0);

  daily = {
    ...daily,
    supplierDebt,
    customerDebt,
    stockValue,
    profit: grossFuel - daily.expenses,
  };

  const stationFuelProducts: ManagerFuelProductRow[] = (stationFuelPrices ?? [])
    .map((row) => {
      const raw = row.fuel_products;
      const product = Array.isArray(raw) ? raw[0] : raw;
      if (!product || typeof product !== "object") return null;
      const p = product as { name: string; product_code: string };
      return {
        id: row.fuel_product_id as string,
        label: `${p.name} (${p.product_code})`,
        sellingPrice: row.current_selling_price != null ? num(row.current_selling_price) : null,
      };
    })
    .filter((p): p is ManagerFuelProductRow => p !== null);

  const openShifts: ManagerOpenShiftRow[] = shiftRows
    .filter((s) => s.status === "open" || s.status === "reopened")
    .map((s) => ({ id: s.id, shift_number: s.shift_number, employee_label: s.employee_label }));

  return {
    station,
    today,
    daily,
    shifts: shiftRows,
    submittedShifts,
    reconciliations: (reconciliations ?? []).map((r) => ({
      shift_id: r.shift_id,
      outcome: r.outcome,
      total_fuel_sales: num(r.total_fuel_sales),
      cash_variance: num(r.cash_variance),
    })),
    tanks: tankRows,
    machines: machineRows,
    expenses: (expenses ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      amount: num(e.amount),
      expense_date: e.expense_date,
      status: e.status,
    })),
    purchases: purchaseRows,
    customers: (customers ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      customer_number: c.customer_number,
      credit_status: c.credit_status,
      balance: balanceByCustomer.get(c.id) ?? 0,
    })),
    expenseCategories: (expenseCategories ?? []).map((c) => ({ id: c.id, name: c.name })),
    suppliers: (suppliers ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      is_fuel_supplier: Boolean(s.is_fuel_supplier),
    })),
    fuelProducts: stationFuelProducts,
    openShifts,
    error: null,
  };
}

export function shiftStatusLabel(status: string): string {
  const map: Record<string, string> = {
    open: "Open",
    reopened: "Reopened",
    submitted: "Submitted",
    approved: "Approved",
    locked: "Locked",
  };
  return map[status] ?? status;
}