import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CustomerStatementData,
  OperationsReport,
  PricedFuelProduct,
  StatementCustomer,
} from "@/lib/reports/types";

export function nairobiTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date());
}

export function presetRange(kind: "day" | "week" | "month"): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  if (kind === "day") {
    const today = nairobiTodayIso();
    return { from: today, to: today };
  }
  if (kind === "week") from.setDate(from.getDate() - 6);
  else from.setDate(from.getDate() - 29);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export async function fetchOperationsReport(
  supabase: SupabaseClient,
  orgId: string,
  stationId: string,
  dateFrom: string,
  dateTo: string
): Promise<OperationsReport> {
  const { data, error } = await supabase.rpc("org_operations_report", {
    p_organisation_id: orgId,
    p_date_from: dateFrom,
    p_date_to: dateTo,
    p_station_id: stationId,
    p_intent: "view",
  });
  if (error) throw new Error(error.message);
  if (!data || typeof data !== "object") throw new Error("No report data");
  return data as OperationsReport;
}

export async function fetchFuelProducts(
  supabase: SupabaseClient,
  stationId: string
): Promise<PricedFuelProduct[]> {
  const { data } = await supabase
    .from("station_fuel_products")
    .select("current_selling_price, current_purchase_price")
    .eq("station_id", stationId)
    .eq("active", true);
  return (data ?? []).map((row) => ({
    sellPrice: row.current_selling_price != null ? Number(row.current_selling_price) : null,
    buyPrice: row.current_purchase_price != null ? Number(row.current_purchase_price) : null,
  }));
}

export async function fetchStatementCustomers(
  supabase: SupabaseClient,
  orgId: string
): Promise<StatementCustomer[]> {
  const [{ data: customers }, { data: balances }] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, customer_number, phone, payment_terms, credit_status")
      .eq("organisation_id", orgId)
      .order("name"),
    supabase.from("customer_balances").select("customer_id, balance").eq("organisation_id", orgId),
  ]);
  const balanceById = new Map(
    (balances ?? []).map((b) => [b.customer_id, Number(b.balance ?? 0)])
  );
  return (customers ?? [])
    .map((c) => ({
      id: c.id,
      customer_number: c.customer_number,
      name: c.name,
      phone: c.phone,
      payment_terms: c.payment_terms,
      credit_status: c.credit_status,
      balance: balanceById.get(c.id) ?? 0,
    }))
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
}

export async function fetchCustomerStatement(
  supabase: SupabaseClient,
  orgId: string,
  stationId: string,
  customerId: string
): Promise<CustomerStatementData> {
  const [{ data: station }, { data: org }, { data: customer }, { data: balanceRow }, { data: ledger }] =
    await Promise.all([
      supabase
        .from("stations")
        .select("id, name, station_code")
        .eq("id", stationId)
        .eq("organisation_id", orgId)
        .maybeSingle(),
      supabase.from("organisations").select("name").eq("id", orgId).maybeSingle(),
      supabase
        .from("customers")
        .select("id, name, customer_number, credit_status, credit_limit, phone, payment_terms")
        .eq("id", customerId)
        .eq("organisation_id", orgId)
        .maybeSingle(),
      supabase.from("customer_balances").select("balance").eq("customer_id", customerId).maybeSingle(),
      supabase
        .from("customer_ledger_entries")
        .select("id, entry_type, amount, created_at")
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  if (!station || !customer) throw new Error("Customer or station not found");

  const statementDate = new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());

  return {
    customerName: customer.name,
    customerNumber: customer.customer_number,
    creditStatus: customer.credit_status,
    creditLimit: String(customer.credit_limit ?? "0"),
    balance: balanceRow?.balance != null ? String(balanceRow.balance) : "0.00",
    paymentTerms: customer.payment_terms,
    phone: customer.phone,
    stationName: station.name,
    stationCode: station.station_code,
    orgName: org?.name ?? "Organisation",
    statementDate,
    ledger: (ledger ?? []).map((row) => ({
      id: row.id,
      entry_type: row.entry_type,
      amount: String(row.amount),
      created_at: row.created_at,
    })),
  };
}