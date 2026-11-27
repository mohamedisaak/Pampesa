import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomerRow } from "@/components/credit/customers-panel";
import type { CategoryRow, ExpenseRow, SupplierRow } from "@/components/expenses/expenses-panel";
import type { FuelSupplierOption, TankInventoryRow, TankMovementRow } from "@/components/inventory/inventory-panel";
import type { OperationsReport } from "@/components/reports/reports-panel";
import {
  fuelGrossProfit,
  fuelSupplierDebtOwed,
  netFuelProfit,
  totalCustomerDebt,
} from "@/lib/station-profit";
import { addIsoDays, nairobiToday, weekdayLabel } from "@/lib/format-money";

export type PumpSale = {
  id: string;
  title: string;
  detail: string;
  amount: number;
  litres: number | null;
  method: "cash" | "credit";
  date: string | null;
};

export type PumpTank = {
  id: string;
  number: string;
  fuelName: string;
  capacity: number;
  stock: number;
  nozzles: Array<{ id: string; name: string; reading: number | null }>;
};

export type PumpMachine = {
  id: string;
  name: string;
  nozzleCount: number;
  nozzles: Array<{
    id: string;
    name: string;
    fuelName: string;
    tankLabel: string;
    reading: number | null;
  }>;
};

export type PumpNozzle = {
  id: string;
  name: string;
  fuelName: string;
  tankLabel: string;
  stock: number | null;
  reading: number | null;
};

export type PumpProduct = {
  id: string;
  name: string;
  code: string;
  sellPrice: number | null;
  buyPrice: number | null;
};

export type PumpPurchase = {
  id: string;
  date: string;
  tank: string;
  litres: number;
  reference: string | null;
  amount: number;
};

export type PumpEmployee = {
  id: string;
  name: string;
  number: string;
  phone: string | null;
  email: string | null;
  canLogin: boolean;
};

export type PumpRole = {
  id: string;
  name: string;
  code: string;
  system: boolean;
  permissions: number;
  members: number;
};

export type LedgerLine = {
  id: string;
  date: string;
  account: string;
  memo: string;
  debit: number;
  credit: number;
};

export type TrendPoint = { label: string; amount: number };

export type PumpSnapshot = {
  orgId: string;
  stationId: string;
  stationName: string;
  stationCode: string;
  basePath: string;
  today: string;
  migrationError: string | null;
  tanks: PumpTank[];
  machines: PumpMachine[];
  nozzles: PumpNozzle[];
  products: PumpProduct[];
  purchases: PumpPurchase[];
  sales: PumpSale[];
  employees: PumpEmployee[];
  roles: PumpRole[];
  ledger: LedgerLine[];
  customerRows: CustomerRow[];
  supplierRows: SupplierRow[];
  categoryRows: CategoryRow[];
  expenseRows: ExpenseRow[];
  inventoryTanks: TankInventoryRow[];
  movements: TankMovementRow[];
  fuelSuppliers: FuelSupplierOption[];
  todaySales: number;
  todayCash: number;
  todayCredit: number;
  todayLitres: number;
  todayExpenses: number;
  todayPurchases: number;
  monthSales: number;
  monthLitres: number;
  monthExpenses: number;
  monthFuelGrossProfit: number;
  monthNetProfit: number;
  todayFuelGrossProfit: number;
  todayNetProfit: number;
  receivable: number;
  payable: number;
  openingSupplierDebt: number;
  openingCustomerDebt: number;
  fuelSupplierDebtOwed: number;
  customerDebtOwed: number;
  stockValue: number;
  openingBalancesRecorded: boolean;
  dealerMargin: number;
  avgMarginPerLitre: number;
  trend: TrendPoint[];
  expenseByCategory: Array<{ name: string; amount: number; count: number }>;
};

function num(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

async function rowsOf<T>(
  query: PromiseLike<{ data: T[] | null; error: { message?: string; code?: string } | null }>
): Promise<{ rows: T[]; error: string | null }> {
  try {
    const { data, error } = await query;
    if (error) return { rows: [], error: error.message ?? "Query failed" };
    return { rows: data ?? [], error: null };
  } catch (error) {
    return { rows: [], error: error instanceof Error ? error.message : "Query failed" };
  }
}

function isMissing(message: string | null) {
  if (!message) return false;
  const lower = message.toLowerCase();
  return lower.includes("schema cache") || lower.includes("does not exist") || lower.includes("could not find");
}

export async function loadPumpSnapshot(
  supabase: SupabaseClient,
  orgId: string,
  stationId: string
): Promise<PumpSnapshot | null> {
  const { data: station, error: stationError } = await supabase
    .from("stations")
    .select(
      "id, name, station_code, opening_supplier_debt_kes, opening_customer_debt_kes, opening_balances_recorded_at"
    )
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();

  if (stationError || !station) return null;

  const today = nairobiToday();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    tanksQ,
    machinesQ,
    nozzlesQ,
    catalogQ,
    pricesQ,
    customersQ,
    customerVehiclesQ,
    balancesQ,
    suppliersQ,
    categoriesQ,
    expensesQ,
    employeesQ,
    assignmentsQ,
    movementsQ,
    creditQ,
    readingsQ,
    rolesQ,
    rolePermsQ,
    memberRolesQ,
  ] = await Promise.all([
    rowsOf(
      supabase
        .from("tanks")
        .select("id, tank_number, fuel_product_id, capacity_litres, current_stock_litres")
        .eq("station_id", stationId)
        .order("tank_number")
    ),
    rowsOf(
      supabase
        .from("machines")
        .select("id, machine_number, name, nozzle_count")
        .eq("station_id", stationId)
        .order("machine_number")
    ),
    rowsOf(
      supabase
        .from("nozzles")
        .select("id, machine_id, nozzle_number, fuel_product_id, current_tank_id")
        .eq("station_id", stationId)
        .order("nozzle_number")
    ),
    rowsOf(supabase.from("fuel_products").select("id, name, product_code").eq("active", true)),
    rowsOf(
      supabase
        .from("station_fuel_products")
        .select("fuel_product_id, current_selling_price, current_purchase_price, active")
        .eq("station_id", stationId)
    ),
    rowsOf(
      supabase
        .from("customers")
        .select("id, customer_number, name, phone, credit_status, credit_limit")
        .eq("organisation_id", orgId)
        .order("name")
    ),
    rowsOf(
      supabase
        .from("customer_vehicles")
        .select("customer_id, registration")
        .eq("organisation_id", orgId)
        .order("registration")
    ),
    rowsOf(supabase.from("customer_balances").select("customer_id, balance").eq("organisation_id", orgId)),
    rowsOf(
      supabase
        .from("suppliers")
        .select("id, supplier_number, name, phone, is_fuel_supplier, active")
        .eq("organisation_id", orgId)
        .order("name")
    ),
    rowsOf(
      supabase.from("expense_categories").select("id, code, name").eq("organisation_id", orgId).order("name")
    ),
    rowsOf(
      supabase
        .from("expenses")
        .select(
          "id, title, amount, expense_date, status, receipt_reference, station_id, supplier_id, category_id"
        )
        .eq("organisation_id", orgId)
        .eq("station_id", stationId)
        .order("expense_date", { ascending: false })
        .limit(200)
    ),
    rowsOf(
      supabase
        .from("employees")
        .select("id, full_name, employee_number, phone, email, user_id, status")
        .eq("organisation_id", orgId)
        .eq("status", "active")
        .order("full_name")
    ),
    rowsOf(
      supabase.from("employee_station_assignments").select("employee_id").eq("station_id", stationId)
    ),
    rowsOf(
      supabase
        .from("tank_movements")
        .select("id, tank_id, kind, litres_delta, delivery_reference, note, created_at")
        .eq("station_id", stationId)
        .order("created_at", { ascending: false })
        .limit(80)
    ),
    rowsOf(
      supabase
        .from("shift_credit_sales")
        .select("id, amount, litres, customer_label, shifts(start_time)")
        .eq("station_id", stationId)
        .limit(40)
    ),
    rowsOf(
      supabase
        .from("shift_nozzle_assignments")
        .select("nozzle_id, opening_reading, closing_reading")
        .eq("station_id", stationId)
    ),
    rowsOf(
      supabase
        .from("organisation_roles")
        .select("id, code, name, is_system")
        .eq("organisation_id", orgId)
        .order("name")
    ),
    rowsOf(supabase.from("organisation_role_permissions").select("organisation_role_id")),
    rowsOf(supabase.from("organisation_member_roles").select("organisation_role_id")),
  ]);

  let todayReport: OperationsReport | null = null;
  let monthReport: OperationsReport | null = null;
  try {
    const [todayRes, monthRes] = await Promise.all([
      supabase.rpc("org_operations_report", {
        p_organisation_id: orgId,
        p_date_from: today,
        p_date_to: today,
        p_station_id: stationId,
        p_intent: "view",
      }),
      supabase.rpc("org_operations_report", {
        p_organisation_id: orgId,
        p_date_from: monthStart,
        p_date_to: today,
        p_station_id: stationId,
        p_intent: "view",
      }),
    ]);
    if (!todayRes.error && todayRes.data) todayReport = todayRes.data as OperationsReport;
    if (!monthRes.error && monthRes.data) monthReport = monthRes.data as OperationsReport;
  } catch {
    todayReport = null;
    monthReport = null;
  }

  const migrationError =
    [tanksQ, machinesQ, nozzlesQ, customersQ, expensesQ].map((q) => q.error).find((message) => isMissing(message)) ??
    null;

  const fuelName = new Map(
    catalogQ.rows.map((row) => {
      const r = row as { id: string; name: string; product_code: string };
      return [r.id, r.name] as const;
    })
  );
  const priceByProduct = new Map(
    pricesQ.rows.map((row) => {
      const r = row as {
        fuel_product_id: string;
        current_selling_price: unknown;
        current_purchase_price: unknown;
        active: boolean;
      };
      return [r.fuel_product_id, r] as const;
    })
  );

  const products: PumpProduct[] = catalogQ.rows
    .map((row) => {
      const r = row as { id: string; name: string; product_code: string };
      const price = priceByProduct.get(r.id);
      if (price && price.active === false) return null;
      return {
        id: r.id,
        name: r.name,
        code: r.product_code,
        sellPrice: price ? num(price.current_selling_price) : null,
        buyPrice: price?.current_purchase_price != null ? num(price.current_purchase_price) : null,
      };
    })
    .filter((p): p is PumpProduct => p !== null);

  const buyByProduct = new Map(products.map((p) => [p.id, p.buyPrice]));

  const tankRows = tanksQ.rows as Array<{
    id: string;
    tank_number: string;
    fuel_product_id: string;
    capacity_litres: unknown;
    current_stock_litres: unknown;
  }>;
  const tankById = new Map(tankRows.map((t) => [t.id, t]));

  const readingByNozzle = new Map<string, number>();
  for (const row of readingsQ.rows) {
    const r = row as { nozzle_id: string; opening_reading: unknown; closing_reading: unknown };
    const value = num(r.closing_reading ?? r.opening_reading);
    const prev = readingByNozzle.get(r.nozzle_id) ?? 0;
    if (value >= prev) readingByNozzle.set(r.nozzle_id, value);
  }

  const nozzleRows = nozzlesQ.rows as Array<{
    id: string;
    machine_id: string;
    nozzle_number: number;
    fuel_product_id: string | null;
    current_tank_id: string | null;
  }>;

  const nozzles: PumpNozzle[] = nozzleRows.map((n) => {
    const tank = n.current_tank_id ? tankById.get(n.current_tank_id) : undefined;
    const fuel = (n.fuel_product_id && fuelName.get(n.fuel_product_id)) || (tank ? fuelName.get(tank.fuel_product_id) : null) || "Fuel";
    return {
      id: n.id,
      name: `Nozzle ${n.nozzle_number} (${fuel})`,
      fuelName: fuel,
      tankLabel: tank ? `Tank ${tank.tank_number} (${fuel})` : "No tank",
      stock: tank ? num(tank.current_stock_litres) : null,
      reading: readingByNozzle.get(n.id) ?? null,
    };
  });

  const nozzlesByTank = new Map<string, PumpTank["nozzles"]>();
  for (const n of nozzleRows) {
    if (!n.current_tank_id) continue;
    const list = nozzlesByTank.get(n.current_tank_id) ?? [];
    const fuel = (n.fuel_product_id && fuelName.get(n.fuel_product_id)) || "Fuel";
    list.push({
      id: n.id,
      name: `Nozzle ${n.nozzle_number} (${fuel})`,
      reading: readingByNozzle.get(n.id) ?? null,
    });
    nozzlesByTank.set(n.current_tank_id, list);
  }

  const tanks: PumpTank[] = tankRows.map((t) => ({
    id: t.id,
    number: String(t.tank_number),
    fuelName: fuelName.get(t.fuel_product_id) ?? "Fuel",
    capacity: num(t.capacity_litres),
    stock: num(t.current_stock_litres),
    nozzles: nozzlesByTank.get(t.id) ?? [],
  }));

  const machineRows = machinesQ.rows as Array<{
    id: string;
    machine_number: string;
    name: string | null;
    nozzle_count: number | null;
  }>;
  const nozzlesByMachine = new Map<string, PumpMachine["nozzles"]>();
  for (const n of nozzleRows) {
    const list = nozzlesByMachine.get(n.machine_id) ?? [];
    const fuel = (n.fuel_product_id && fuelName.get(n.fuel_product_id)) || "Fuel";
    const tank = n.current_tank_id ? tankById.get(n.current_tank_id) : undefined;
    list.push({
      id: n.id,
      name: `Nozzle ${n.nozzle_number} (${fuel})`,
      fuelName: fuel,
      tankLabel: tank ? `Tank ${tank.tank_number} (${fuel})` : fuel,
      reading: readingByNozzle.get(n.id) ?? null,
    });
    nozzlesByMachine.set(n.machine_id, list);
  }
  const machines: PumpMachine[] = machineRows.map((m) => {
    const list = nozzlesByMachine.get(m.id) ?? [];
    return {
      id: m.id,
      name: m.name?.trim() || `Machine ${m.machine_number}`,
      nozzleCount: list.length || m.nozzle_count || 0,
      nozzles: list,
    };
  });

  const balanceByCustomer = new Map(
    (balancesQ.rows as Array<{ customer_id: string; balance: unknown }>).map((b) => [b.customer_id, num(b.balance)])
  );
  const vehiclesByCustomer = new Map<string, string[]>();
  for (const row of customerVehiclesQ.rows as Array<{ customer_id: string; registration: string }>) {
    const list = vehiclesByCustomer.get(row.customer_id) ?? [];
    list.push(row.registration);
    vehiclesByCustomer.set(row.customer_id, list);
  }
  const customerRows: CustomerRow[] = (customersQ.rows as Array<{
    id: string;
    customer_number: string;
    name: string;
    phone: string | null;
    credit_status: string;
    credit_limit: unknown;
  }>).map((c) => ({
    id: c.id,
    customer_number: c.customer_number,
    name: c.name,
    phone: c.phone,
    credit_status: c.credit_status,
    credit_limit: String(c.credit_limit ?? "0"),
    balance: (balanceByCustomer.get(c.id) ?? 0).toFixed(2),
    vehicles: vehiclesByCustomer.get(c.id) ?? [],
  }));

  const supplierRows: SupplierRow[] = (suppliersQ.rows as SupplierRow[]).map((s) => ({
    id: s.id,
    supplier_number: s.supplier_number,
    name: s.name,
    phone: s.phone,
    is_fuel_supplier: s.is_fuel_supplier,
    active: s.active,
  }));
  const supplierName = new Map(supplierRows.map((s) => [s.id, s.name]));
  const categoryRows: CategoryRow[] = (categoriesQ.rows as CategoryRow[]).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
  }));
  const categoryName = new Map(categoryRows.map((c) => [c.id, c.name]));

  const expenseRows: ExpenseRow[] = (
    expensesQ.rows as Array<{
      id: string;
      title: string;
      amount: unknown;
      expense_date: string;
      status: string;
      receipt_reference: string | null;
      station_id: string | null;
      supplier_id: string | null;
      category_id: string | null;
    }>
  ).map((row) => ({
    id: row.id,
    title: row.title,
    amount: String(row.amount ?? "0"),
    expense_date: String(row.expense_date).slice(0, 10),
    status: row.status,
    station_id: row.station_id ?? stationId,
    station_name: station.name,
    supplier_name: row.supplier_id ? (supplierName.get(row.supplier_id) ?? null) : null,
    category_name: row.category_id ? (categoryName.get(row.category_id) ?? null) : null,
    receipt_reference: row.receipt_reference,
  }));

  const assigned = new Set(
    (assignmentsQ.rows as Array<{ employee_id: string }>).map((a) => a.employee_id)
  );
  const employeeRows = employeesQ.rows as Array<{
    id: string;
    full_name: string;
    employee_number: string;
    phone: string | null;
    email: string | null;
    user_id: string | null;
  }>;
  const stationEmployees = employeeRows.filter((e) => assigned.size === 0 || assigned.has(e.id));
  const employees: PumpEmployee[] = (stationEmployees.length > 0 ? stationEmployees : employeeRows).map((e) => ({
    id: e.id,
    name: e.full_name,
    number: e.employee_number,
    phone: e.phone,
    email: e.email,
    canLogin: Boolean(e.user_id),
  }));

  const permCount = new Map<string, number>();
  for (const row of rolePermsQ.rows as Array<{ organisation_role_id: string }>) {
    permCount.set(row.organisation_role_id, (permCount.get(row.organisation_role_id) ?? 0) + 1);
  }
  const memberCount = new Map<string, number>();
  for (const row of memberRolesQ.rows as Array<{ organisation_role_id: string }>) {
    memberCount.set(row.organisation_role_id, (memberCount.get(row.organisation_role_id) ?? 0) + 1);
  }
  const roles: PumpRole[] = (rolesQ.rows as Array<{ id: string; code: string; name: string; is_system: boolean }>).map(
    (r) => ({
      id: r.id,
      name: r.name,
      code: r.code,
      system: r.is_system,
      permissions: permCount.get(r.id) ?? 0,
      members: memberCount.get(r.id) ?? 0,
    })
  );

  const movementRows = movementsQ.rows as Array<{
    id: string;
    tank_id: string;
    kind: string;
    litres_delta: unknown;
    delivery_reference: string | null;
    note: string | null;
    created_at: string;
  }>;
  const movements: TankMovementRow[] = movementRows.map((m) => ({
    id: m.id,
    kind: m.kind,
    litres_delta: String(m.litres_delta ?? "0"),
    delivery_reference: m.delivery_reference,
    note: m.note,
    created_at: m.created_at,
    tank_number: tankById.get(m.tank_id)?.tank_number ?? "—",
  }));
  const purchases: PumpPurchase[] = movementRows
    .filter((m) => m.kind === "delivery")
    .map((m) => {
      const tank = tankById.get(m.tank_id);
      const buy = tank ? (buyByProduct.get(tank.fuel_product_id) ?? 0) : 0;
      const litres = num(m.litres_delta);
      return {
        id: m.id,
        date: m.created_at.slice(0, 10),
        tank: tank ? `Tank ${tank.tank_number}` : "Tank",
        litres,
        reference: m.delivery_reference,
        amount: buy ? litres * buy : 0,
      };
    });

  let creditRows = creditQ.rows;
  if (creditQ.error) {
    const fallback = await rowsOf(
      supabase
        .from("shift_credit_sales")
        .select("id, amount, litres, customer_label")
        .eq("station_id", stationId)
        .limit(40)
    );
    creditRows = fallback.rows as typeof creditRows;
  }

  const sales: PumpSale[] = [];
  for (const row of creditRows) {
    const r = row as {
      id: string;
      amount: unknown;
      litres: unknown;
      customer_label: string | null;
      shifts: { start_time: string } | { start_time: string }[] | null;
    };
    const shift = one(r.shifts);
    const litres = num(r.litres);
    const customer = r.customer_label?.trim() || "Credit customer";
    sales.push({
      id: r.id,
      title: "Fuel",
      detail: `${litres ? `${litres.toLocaleString("en-KE", { maximumFractionDigits: 2 })} L · ` : ""}${customer}`,
      amount: num(r.amount),
      litres,
      method: "credit",
      date: shift?.start_time?.slice(0, 10) ?? null,
    });
  }
  if (sales.length === 0 && monthReport?.cash_variances) {
    for (const row of monthReport.cash_variances) {
      sales.push({
        id: row.shift_id,
        title: `Shift ${row.shift_number}`,
        detail: row.shift_date,
        amount: num(row.total_fuel_sales),
        litres: null,
        method: "cash",
        date: row.shift_date,
      });
    }
  }

  const ledger: LedgerLine[] = [
    ...expenseRows.map((e) => ({
      id: `exp-${e.id}`,
      date: e.expense_date,
      account: e.category_name ?? "Expense",
      memo: e.title,
      debit: num(e.amount),
      credit: 0,
    })),
    ...sales
      .filter((s) => s.method === "credit")
      .map((s) => ({
        id: `sale-${s.id}`,
        date: s.date ?? today,
        account: "Sales revenue",
        memo: s.detail,
        debit: 0,
        credit: s.amount,
      })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const todaySales = num(todayReport?.sales.total_fuel_sales);
  const todayCredit = num(todayReport?.sales.credit_sales);
  const todayCash = Math.max(0, todaySales - todayCredit);
  const todayLitres = num(todayReport?.sales.total_litres);
  const todayExpenses = expenseRows
    .filter((e) => e.expense_date === today && e.status !== "rejected")
    .reduce((sum, e) => sum + num(e.amount), 0);
  const todayPurchases = purchases.filter((p) => p.date === today).reduce((sum, p) => sum + p.amount, 0);
  const monthSales = num(monthReport?.sales.total_fuel_sales);
  const monthLitres = num(monthReport?.sales.total_litres);
  const monthStartDate = monthStart;
  const monthExpenses = expenseRows
    .filter((e) => e.expense_date >= monthStartDate && e.expense_date <= today && e.status !== "rejected")
    .reduce((sum, e) => sum + num(e.amount), 0);

  const fuelSupplierIds = new Set(supplierRows.filter((s) => s.is_fuel_supplier).map((s) => s.id));
  const unpaidFuelSupplierExpenses = (
    expensesQ.rows as Array<{ supplier_id: string | null; amount: unknown; status: string }>
  )
    .filter(
      (e) =>
        e.supplier_id &&
        fuelSupplierIds.has(e.supplier_id) &&
        (e.status === "pending" || e.status === "approved")
    )
    .reduce((sum, e) => sum + num(e.amount), 0);

  const byDate = new Map<string, number>();
  for (const row of monthReport?.cash_variances ?? []) {
    const key = row.shift_date.slice(0, 10);
    byDate.set(key, (byDate.get(key) ?? 0) + num(row.total_fuel_sales));
  }
  const trend: TrendPoint[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const iso = addIsoDays(today, -i);
    trend.push({ label: weekdayLabel(iso), amount: byDate.get(iso) ?? 0 });
  }

  const receivable = customerRows.reduce((sum, c) => sum + Math.max(0, num(c.balance)), 0);
  const payable = expenseRows
    .filter((e) => e.supplier_name && (e.status === "pending" || e.status === "approved"))
    .reduce((sum, e) => sum + num(e.amount), 0);
  const openingSupplierDebt = num(
    (station as { opening_supplier_debt_kes?: unknown }).opening_supplier_debt_kes
  );
  const openingCustomerDebt = num(
    (station as { opening_customer_debt_kes?: unknown }).opening_customer_debt_kes
  );
  const openingBalancesRecorded = Boolean(
    (station as { opening_balances_recorded_at?: string | null }).opening_balances_recorded_at
  );
  const fuelSupplierDebt = fuelSupplierDebtOwed(openingSupplierDebt, unpaidFuelSupplierExpenses);
  const customerDebtOwed = totalCustomerDebt(receivable, openingCustomerDebt);
  const monthFuelGrossProfit = fuelGrossProfit(monthSales, monthLitres, products);
  const todayFuelGrossProfit = fuelGrossProfit(todaySales, todayLitres, products);
  const monthNetProfit = netFuelProfit(monthFuelGrossProfit, monthExpenses);
  const todayNetProfit = netFuelProfit(todayFuelGrossProfit, todayExpenses);
  const stockValue = tanks.reduce((sum, t) => {
    const tank = tankById.get(t.id);
    const buy = tank ? (buyByProduct.get(tank.fuel_product_id) ?? 0) : 0;
    return sum + t.stock * (buy ?? 0);
  }, 0);

  const margins = products.filter((p) => p.sellPrice != null && p.buyPrice != null);
  const avgMargin =
    margins.length > 0
      ? margins.reduce((sum, p) => sum + ((p.sellPrice ?? 0) - (p.buyPrice ?? 0)), 0) / margins.length
      : 0;
  const avgMarginPerLitre = avgMargin;

  const categoryTotals = new Map<string, { amount: number; count: number }>();
  for (const e of expenseRows.filter((row) => row.status !== "rejected")) {
    const name = e.category_name ?? "Uncategorised";
    const prev = categoryTotals.get(name) ?? { amount: 0, count: 0 };
    categoryTotals.set(name, { amount: prev.amount + num(e.amount), count: prev.count + 1 });
  }

  return {
    orgId,
    stationId,
    stationName: station.name,
    stationCode: station.station_code,
    basePath: `/dashboard/org/${orgId}/stations/${stationId}`,
    today,
    migrationError,
    tanks,
    machines,
    nozzles,
    products,
    purchases,
    sales,
    employees,
    roles,
    ledger,
    customerRows,
    supplierRows,
    categoryRows,
    expenseRows,
    inventoryTanks: tanks.map((t) => ({
      id: t.id,
      tank_number: t.number,
      fuel_label: t.fuelName,
      capacity_litres: String(t.capacity),
      current_stock_litres: String(t.stock),
    })),
    movements,
    fuelSuppliers: supplierRows.filter((s) => s.active && s.is_fuel_supplier).map((s) => ({ id: s.id, name: s.name })),
    todaySales,
    todayCash,
    todayCredit,
    todayLitres,
    todayExpenses,
    todayPurchases,
    monthSales,
    monthLitres,
    monthExpenses,
    monthFuelGrossProfit,
    monthNetProfit,
    todayFuelGrossProfit,
    todayNetProfit,
    receivable,
    payable,
    openingSupplierDebt,
    openingCustomerDebt,
    fuelSupplierDebtOwed: fuelSupplierDebt,
    customerDebtOwed,
    stockValue,
    openingBalancesRecorded,
    dealerMargin: avgMargin * todayLitres,
    avgMarginPerLitre,
    trend,
    expenseByCategory: [...categoryTotals.entries()]
      .map(([name, value]) => ({ name, ...value }))
      .sort((a, b) => b.amount - a.amount),
  };
}
