import { notFound, redirect } from "next/navigation";
import {
  getSchemaMigrationError,
  MigrationRequiredNotice,
} from "@/components/station/migration-required-notice";
import {
  ExpensesPanel,
  type CategoryRow,
  type ExpenseRow,
  type SupplierRow,
} from "@/components/expenses/expenses-panel";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationExpensesPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: station, error: stationError } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();
  if (stationError || !station) notFound();

  const queries = await Promise.all([
    supabase
      .from("suppliers")
      .select("id, supplier_number, name, phone, is_fuel_supplier, active")
      .eq("organisation_id", orgId)
      .order("name"),
    supabase
      .from("expense_categories")
      .select("id, code, name")
      .eq("organisation_id", orgId)
      .order("name"),
    supabase
      .from("expenses")
      .select(
        "id, title, amount, expense_date, status, receipt_reference, station_id, supplier_id, category_id, stations (name), suppliers (name), expense_categories (name)"
      )
      .eq("organisation_id", orgId)
      .eq("station_id", stationId)
      .order("expense_date", { ascending: false })
      .limit(100),
  ]);

  const migrationError = getSchemaMigrationError(queries);
  const [{ data: suppliers }, { data: categories }, { data: expenses }] = queries;

  const expenseRows: ExpenseRow[] =
    expenses?.map((row) => {
      const stationRaw = row.stations;
      const supplierRaw = row.suppliers;
      const categoryRaw = row.expense_categories;
      const stationName =
        stationRaw && typeof stationRaw === "object" && !Array.isArray(stationRaw)
          ? (stationRaw as { name: string }).name
          : Array.isArray(stationRaw)
            ? stationRaw[0]?.name
            : station.name;
      const supplierName =
        supplierRaw && typeof supplierRaw === "object" && !Array.isArray(supplierRaw)
          ? (supplierRaw as { name: string }).name
          : Array.isArray(supplierRaw)
            ? supplierRaw[0]?.name
            : null;
      const categoryName =
        categoryRaw && typeof categoryRaw === "object" && !Array.isArray(categoryRaw)
          ? (categoryRaw as { name: string }).name
          : Array.isArray(categoryRaw)
            ? categoryRaw[0]?.name
            : null;
      return {
        id: row.id,
        title: row.title,
        amount: String(row.amount),
        expense_date: row.expense_date,
        status: row.status,
        station_id: row.station_id ?? stationId,
        station_name: stationName ?? null,
        supplier_name: supplierName ?? null,
        category_name: categoryName ?? null,
        receipt_reference: row.receipt_reference,
      };
    }) ?? [];

  const supplierRows: SupplierRow[] =
    suppliers?.map((s) => ({
      id: s.id,
      supplier_number: s.supplier_number,
      name: s.name,
      phone: s.phone,
      is_fuel_supplier: s.is_fuel_supplier,
      active: s.active,
    })) ?? [];

  const categoryRows: CategoryRow[] =
    categories?.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
    })) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Expenses</h1>
          <p className="text-sm text-slate-500">Station spending for {station.name}</p>
        </div>
      </div>
      {migrationError && (
        <MigrationRequiredNotice
          summary="Expenses need the Phase 7 migration. Run supabase db push --remote, then reload."
          detail={migrationError}
        />
      )}
      {!migrationError && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <ExpensesPanel
            orgId={orgId}
            stations={[{ id: station.id, name: station.name }]}
            suppliers={supplierRows}
            categories={categoryRows}
            expenses={expenseRows}
            focusStationId={stationId}
            section="expenses"
          />
        </div>
      )}
    </div>
  );
}