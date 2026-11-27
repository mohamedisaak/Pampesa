import type { SupabaseClient } from "@supabase/supabase-js";
import { getSchemaMigrationError } from "@/components/station/migration-required-notice";

export type StationShiftBundle = {
  station: { id: string; name: string; station_code: string };
  stationEmployees: Array<{ id: string; full_name: string; employee_number: string }>;
  machines: Array<{ id: string; name: string; machine_number: string }>;
  nozzles: Array<{
    id: string;
    machine_id: string;
    nozzle_number: number;
    fuel_product_id: string | null;
  }>;
  shifts: Array<{
    id: string;
    shift_number: string;
    employee_id: string;
    status: string;
    opening_m_pesa_balance: string;
    opening_cash_balance: string | null;
    start_time: string;
  }>;
  machineAssignments: Array<{ id: string; shift_id: string; machine_id: string }>;
  nozzleAssignments: Array<{
    id: string;
    shift_id: string;
    nozzle_id: string;
    opening_reading: string;
    closing_reading: string | null;
    status: string;
  }>;
  tillMovements: Array<{ id: string; shift_id: string; kind: string; amount: string; note: string | null }>;
  creditSales: Array<{
    id: string;
    shift_id: string;
    amount: string;
    litres: string;
    customer_label: string | null;
    customer_id: string | null;
    credit_sale_id: string | null;
    fuel_product_id: string | null;
    vehicle_registration: string | null;
  }>;
  customerPayments: Array<{
    id: string;
    shift_id: string;
    amount: string;
    customer_id: string | null;
    customer_label: string | null;
    payment_method: string;
    note: string | null;
  }>;
  reconciliations: Array<Record<string, unknown> & { shift_id: string }>;
  migrationError: ReturnType<typeof getSchemaMigrationError>;
  creditCustomers: Array<{ id: string; name: string; customer_number: string; vehicles: string[] }>;
  creditMigrationError: ReturnType<typeof getSchemaMigrationError>;
  fuelProducts: Array<{ id: string; label: string }>;
  stationTanks: Array<{
    id: string;
    tank_number: string;
    fuel_label: string;
    current_stock_litres: string;
  }>;
  shiftTankDips: Array<{
    shift_id: string;
    tank_id: string;
    opening_dip: string;
    closing_dip: string | null;
  }>;
  inventoryMigrationError: ReturnType<typeof getSchemaMigrationError>;
  lastClosingByNozzle: Record<string, string>;
};

type LoadOptions = {
  shiftStatuses: string[];
};

export async function loadStationShiftBundle(
  supabase: SupabaseClient,
  orgId: string,
  stationId: string,
  { shiftStatuses }: LoadOptions
): Promise<StationShiftBundle | null> {
  const { data: station, error } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();

  if (error || !station) return null;

  const [
    { data: employees },
    { data: machines },
    { data: nozzles },
    { data: shifts },
    { data: machineAssignments },
    { data: nozzleAssignments },
  ] = await Promise.all([
    supabase
      .from("employee_station_assignments")
      .select("employee_id, employees (id, full_name, employee_number)")
      .eq("station_id", stationId),
    supabase
      .from("machines")
      .select("id, name, machine_number")
      .eq("station_id", stationId)
      .order("machine_number"),
    supabase
      .from("nozzles")
      .select("id, machine_id, nozzle_number, fuel_product_id")
      .eq("station_id", stationId),
    supabase
      .from("shifts")
      .select(
        "id, shift_number, employee_id, status, opening_m_pesa_balance, opening_cash_balance, start_time, end_time"
      )
      .eq("station_id", stationId)
      .in("status", shiftStatuses)
      .order("start_time", { ascending: false }),
    supabase.from("shift_machine_assignments").select("id, shift_id, machine_id").eq("station_id", stationId),
    supabase
      .from("shift_nozzle_assignments")
      .select("id, shift_id, nozzle_id, opening_reading, closing_reading, status")
      .eq("station_id", stationId),
  ]);

  const shiftIds = new Set((shifts ?? []).map((s) => s.id));

  const inventoryQueries = await Promise.all([
    supabase
      .from("tanks")
      .select("id, tank_number, fuel_product_id, current_stock_litres")
      .eq("station_id", stationId)
      .order("tank_number"),
    supabase.from("fuel_products").select("id, name, product_code").eq("active", true),
    supabase
      .from("shift_tank_dips")
      .select("shift_id, tank_id, opening_dip, closing_dip")
      .eq("station_id", stationId),
  ]);
  const inventoryMigrationError = getSchemaMigrationError(inventoryQueries);
  const [{ data: stationTanks }, { data: fuelCatalog }, { data: tankDips }] = inventoryQueries;
  const fuelLabel = new Map(
    (fuelCatalog ?? []).map((p) => [p.id, `${p.name} (${p.product_code})`])
  );

  const creditQueries = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, customer_number")
      .eq("organisation_id", orgId)
      .eq("credit_status", "approved")
      .order("name"),
    supabase
      .from("station_fuel_products")
      .select("fuel_product_id, current_selling_price, fuel_products (product_code, name)")
      .eq("station_id", stationId)
      .eq("active", true),
    supabase
      .from("customer_vehicles")
      .select("customer_id, registration")
      .eq("organisation_id", orgId)
      .order("registration"),
  ]);
  const creditMigrationError = getSchemaMigrationError(creditQueries);
  const [{ data: approvedCustomers }, { data: stationFuelProducts }, { data: customerVehicles }] = creditQueries;
  const vehiclesByCustomer = new Map<string, string[]>();
  for (const row of customerVehicles ?? []) {
    const list = vehiclesByCustomer.get(row.customer_id) ?? [];
    list.push(row.registration);
    vehiclesByCustomer.set(row.customer_id, list);
  }

  type FuelCatalogRow = { product_code: string; name: string };
  const fuelProducts = (stationFuelProducts ?? [])
    .map((row) => {
      const raw = row.fuel_products;
      const product = (Array.isArray(raw) ? raw[0] : raw) as FuelCatalogRow | null;
      if (!product) return null;
      return {
        id: row.fuel_product_id as string,
        label: `${product.name} (${product.product_code}) @ ${row.current_selling_price} KES/L`,
      };
    })
    .filter((p): p is { id: string; label: string } => p !== null);

  const reconciliationQueries = await Promise.all([
    supabase
      .from("shift_reconciliations")
      .select(
        "shift_id, outcome, total_litres, total_fuel_sales, mpesa_fuel_collections, withdrawals_total, fees_total, debt_payments_total, credit_sales, other_non_cash, expected_cash, actual_cash_count, cash_variance, flags"
      )
      .eq("station_id", stationId),
    supabase
      .from("shift_till_movements")
      .select("id, shift_id, kind, amount, note")
      .eq("station_id", stationId),
    supabase
      .from("shift_credit_sales")
      .select(
        "id, shift_id, amount, litres, customer_label, customer_id, credit_sale_id, credit_sales ( fuel_product_id, vehicle_registration )"
      )
      .eq("station_id", stationId),
    supabase
      .from("customer_ledger_entries")
      .select(
        "shift_id, amount, customer_id, customer_payment_id, customers ( name, customer_number ), customer_payments ( id, payment_method, note, recorded_by, created_at )"
      )
      .eq("organisation_id", orgId)
      .eq("entry_type", "payment"),
    supabase.from("employees").select("id, user_id").eq("organisation_id", orgId),
  ]);
  const migrationError = getSchemaMigrationError(reconciliationQueries);
  const [
    { data: reconciliations },
    { data: tillMovements },
    { data: creditSales },
    { data: paymentLedger },
    { data: orgEmployees },
  ] = reconciliationQueries;

  const employeeIdByUserId = new Map<string, string>();
  for (const emp of orgEmployees ?? []) {
    if (emp.user_id) employeeIdByUserId.set(emp.user_id as string, emp.id as string);
  }

  const shiftAttribution = (shifts ?? []).map((s) => ({
    id: s.id as string,
    employee_id: s.employee_id as string,
    start_ms: new Date(s.start_time as string).getTime(),
    end_ms: s.end_time != null ? new Date(s.end_time as string).getTime() : Number.POSITIVE_INFINITY,
  }));

  const resolvePaymentShiftId = (row: {
    shift_id?: string | null;
    customer_payments?: unknown;
  }): string | null => {
    const explicit = row.shift_id as string | null | undefined;
    if (explicit && shiftIds.has(explicit)) return explicit;

    const rawPay = row.customer_payments;
    const pay = Array.isArray(rawPay) ? rawPay[0] : rawPay;
    const payRecord =
      pay && typeof pay === "object"
        ? (pay as { recorded_by?: string | null; created_at?: string })
        : null;
    const recordedBy = payRecord?.recorded_by;
    const createdAt = payRecord?.created_at;
    if (!recordedBy || !createdAt) return null;

    const employeeId = employeeIdByUserId.get(recordedBy);
    if (!employeeId) return null;

    const createdMs = new Date(createdAt).getTime();
    let best: { id: string; start_ms: number } | null = null;
    for (const shift of shiftAttribution) {
      if (shift.employee_id !== employeeId) continue;
      if (createdMs < shift.start_ms || createdMs > shift.end_ms) continue;
      if (!best || shift.start_ms > best.start_ms) {
        best = { id: shift.id, start_ms: shift.start_ms };
      }
    }
    return best?.id ?? null;
  };

  type StationEmployee = { id: string; full_name: string; employee_number: string };
  const stationEmployees: StationEmployee[] =
    employees
      ?.map((row): StationEmployee | null => {
        const raw = row.employees;
        const emp = Array.isArray(raw) ? raw[0] : raw;
        if (!emp || typeof emp !== "object") return null;
        return emp as StationEmployee;
      })
      .filter((e): e is StationEmployee => e !== null) ?? [];

  const filterByShift = <T extends { shift_id: string }>(rows: T[] | null) =>
    (rows ?? []).filter((row) => shiftIds.has(row.shift_id));

  const { data: nozzleClosingHistory } = await supabase
    .from("shift_nozzle_assignments")
    .select("nozzle_id, closing_reading, assignment_end")
    .eq("station_id", stationId)
    .not("closing_reading", "is", null)
    .order("assignment_end", { ascending: false, nullsFirst: false });

  const lastClosingByNozzle: Record<string, string> = {};
  for (const row of nozzleClosingHistory ?? []) {
    const nozzleId = row.nozzle_id as string;
    if (!lastClosingByNozzle[nozzleId]) {
      lastClosingByNozzle[nozzleId] = String(row.closing_reading);
    }
  }

  return {
    station,
    stationEmployees,
    machines: machines ?? [],
    nozzles: nozzles ?? [],
    shifts: (shifts ?? []).map((s) => ({
      ...s,
      opening_m_pesa_balance: String(s.opening_m_pesa_balance),
      opening_cash_balance: s.opening_cash_balance != null ? String(s.opening_cash_balance) : null,
    })),
    machineAssignments: filterByShift(machineAssignments),
    nozzleAssignments: filterByShift(nozzleAssignments ?? []).map((n) => ({
      ...n,
      opening_reading: String(n.opening_reading),
      closing_reading: n.closing_reading != null ? String(n.closing_reading) : null,
    })),
    tillMovements: filterByShift(tillMovements).map((row) => ({
      ...row,
      amount: String(row.amount),
    })),
    creditSales: filterByShift(creditSales).map((row) => {
      const rawSale = row.credit_sales;
      const sale = Array.isArray(rawSale) ? rawSale[0] : rawSale;
      const saleRecord =
        sale && typeof sale === "object"
          ? (sale as { fuel_product_id?: string; vehicle_registration?: string | null })
          : null;
      return {
        id: row.id as string,
        shift_id: row.shift_id as string,
        amount: String(row.amount),
        litres: String(row.litres),
        customer_label: (row.customer_label as string | null) ?? null,
        customer_id: (row.customer_id as string | null) ?? null,
        credit_sale_id: (row.credit_sale_id as string | null) ?? null,
        fuel_product_id: saleRecord?.fuel_product_id ?? null,
        vehicle_registration: saleRecord?.vehicle_registration ?? null,
      };
    }),
    customerPayments: (paymentLedger ?? []).flatMap((row) => {
      const resolvedShiftId = resolvePaymentShiftId(row);
      if (!resolvedShiftId || !shiftIds.has(resolvedShiftId)) return [];

      const rawPay = row.customer_payments;
      const pay = Array.isArray(rawPay) ? rawPay[0] : rawPay;
      const payRecord =
        pay && typeof pay === "object"
          ? (pay as { id?: string; payment_method?: string; note?: string | null })
          : null;
      const paymentId = (payRecord?.id as string | undefined) ?? (row.customer_payment_id as string | null);
      if (!paymentId) return [];
      const rawCust = row.customers;
      const cust = Array.isArray(rawCust) ? rawCust[0] : rawCust;
      const custRecord =
        cust && typeof cust === "object" ? (cust as { name?: string; customer_number?: string }) : null;
      const label = custRecord?.name ?? null;
      return [
        {
          id: paymentId,
          shift_id: resolvedShiftId,
          amount: String(row.amount),
          customer_id: (row.customer_id as string | null) ?? null,
          customer_label: label,
          payment_method: payRecord?.payment_method ?? "cash",
          note: payRecord?.note ?? null,
        },
      ];
    }),
    reconciliations: filterByShift(reconciliations ?? []).map((row) => ({
      ...row,
      shift_id: row.shift_id as string,
      total_litres: row.total_litres != null ? String(row.total_litres) : null,
      total_fuel_sales: row.total_fuel_sales != null ? String(row.total_fuel_sales) : null,
      mpesa_fuel_collections:
        row.mpesa_fuel_collections != null ? String(row.mpesa_fuel_collections) : null,
      withdrawals_total: row.withdrawals_total != null ? String(row.withdrawals_total) : null,
      fees_total: row.fees_total != null ? String(row.fees_total) : null,
      debt_payments_total:
        row.debt_payments_total != null ? String(row.debt_payments_total) : null,
      credit_sales: row.credit_sales != null ? String(row.credit_sales) : null,
      other_non_cash: row.other_non_cash != null ? String(row.other_non_cash) : null,
      expected_cash: row.expected_cash != null ? String(row.expected_cash) : null,
      actual_cash_count: row.actual_cash_count != null ? String(row.actual_cash_count) : null,
      cash_variance: row.cash_variance != null ? String(row.cash_variance) : null,
      flags: Array.isArray(row.flags) ? row.flags.map(String) : [],
    })),
    migrationError,
    creditCustomers:
      approvedCustomers?.map((c) => ({
        id: c.id,
        name: c.name,
        customer_number: c.customer_number,
        vehicles: vehiclesByCustomer.get(c.id) ?? [],
      })) ?? [],
    creditMigrationError,
    fuelProducts,
    stationTanks:
      stationTanks?.map((t) => ({
        id: t.id,
        tank_number: t.tank_number,
        fuel_label: fuelLabel.get(t.fuel_product_id) ?? "Fuel",
        current_stock_litres: String(t.current_stock_litres ?? "0"),
      })) ?? [],
    shiftTankDips: filterByShift(tankDips).map((d) => ({
      shift_id: d.shift_id,
      tank_id: d.tank_id,
      opening_dip: String(d.opening_dip),
      closing_dip: d.closing_dip != null ? String(d.closing_dip) : null,
    })),
    inventoryMigrationError,
    lastClosingByNozzle,
  };
}