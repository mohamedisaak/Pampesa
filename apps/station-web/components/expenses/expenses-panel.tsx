"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  expenseTitleSchema,
  kenyanPhoneSchema,
  moneySchema,
  supplierNameSchema,
  supplierNumberSchema,
} from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export type SupplierRow = {
  id: string;
  supplier_number: string;
  name: string;
  phone: string | null;
  is_fuel_supplier: boolean;
  active: boolean;
};

export type CategoryRow = {
  id: string;
  code: string;
  name: string;
};

export type ExpenseRow = {
  id: string;
  title: string;
  amount: string;
  expense_date: string;
  status: string;
  station_id: string | null;
  station_name: string | null;
  supplier_name: string | null;
  category_name: string | null;
  receipt_reference: string | null;
};

export type StationOption = { id: string; name: string };

const supplierSchema = z.object({
  name: supplierNameSchema,
  supplierNumber: supplierNumberSchema,
  phone: z.union([z.literal(""), kenyanPhoneSchema]),
  isFuelSupplier: z.boolean(),
});

const categorySchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(80),
});

const expenseSchema = z.object({
  title: expenseTitleSchema,
  amount: moneySchema,
  stationId: z.string(),
  supplierId: z.string(),
  categoryId: z.string(),
  expenseDate: z.string().optional(),
  receiptReference: z.string().max(80).optional(),
  description: z.string().max(500).optional(),
});

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  paid: "Paid",
};

export function ExpensesPanel({
  orgId,
  stations,
  suppliers,
  categories,
  expenses,
  focusStationId,
  section = "all",
}: {
  orgId: string;
  stations: StationOption[];
  suppliers: SupplierRow[];
  categories: CategoryRow[];
  expenses: ExpenseRow[];
  /** When set, list and new expenses default to this station (station page). */
  focusStationId?: string;
  section?: "all" | "expenses" | "suppliers" | "categories";
}) {
  const visibleExpenses = focusStationId
    ? expenses.filter((e) => e.station_id === focusStationId)
    : expenses;
  const showSuppliers = section === "all" || section === "suppliers";
  const showCategories = section === "all" || section === "categories";
  const showExpenses = section === "all" || section === "expenses";
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const supplierForm = useForm<z.infer<typeof supplierSchema>>({
    resolver: zodResolver(supplierSchema),
    defaultValues: { name: "", supplierNumber: "", phone: "", isFuelSupplier: true },
  });

  const categoryForm = useForm<z.infer<typeof categorySchema>>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: "" },
  });

  const expenseForm = useForm<z.infer<typeof expenseSchema>>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      title: "",
      amount: "",
      stationId: focusStationId ?? "",
      supplierId: "",
      categoryId: categories[0]?.id ?? "",
      expenseDate: new Date().toISOString().slice(0, 10),
      receiptReference: "",
      description: "",
    },
  });

  async function refresh() {
    router.refresh();
  }

  async function runExpenseAction(expenseId: string, action: () => Promise<void>) {
    setBusyId(expenseId);
    setError(null);
    try {
      await action();
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-10">
      {error && <p className="text-sm text-red-600">{error}</p>}

      {showSuppliers && (
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Suppliers</h2>
        <p className="text-sm text-gray-600">
          Mark <strong>Fuel supplier</strong> for vendors you receive deliveries from.
        </p>
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={supplierForm.handleSubmit(async (values) => {
            setError(null);
            const supabase = createClient();
            const { error: rpcError } = await supabase.rpc("create_supplier", {
              p_organisation_id: orgId,
              p_name: values.name,
              p_supplier_number: values.supplierNumber || undefined,
              p_phone: values.phone || undefined,
              p_is_fuel_supplier: values.isFuelSupplier,
            });
            if (rpcError) {
              setError(rpcError.message);
              return;
            }
            supplierForm.reset({ name: "", supplierNumber: "", phone: "", isFuelSupplier: true });
            await refresh();
          })}
        >
          <Input placeholder="Supplier name" className="sm:col-span-2" {...supplierForm.register("name")} />
          <Input placeholder="Code (optional)" {...supplierForm.register("supplierNumber")} />
          <Input placeholder="Phone +2547…" {...supplierForm.register("phone")} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" {...supplierForm.register("isFuelSupplier")} />
            Fuel supplier
          </label>
          <Button type="submit" className="bg-brand text-white sm:col-span-2" disabled={supplierForm.formState.isSubmitting}>
            Add supplier
          </Button>
        </form>
        {suppliers.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {suppliers.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2">
                <span>
                  {s.name} ({s.supplier_number})
                  {s.is_fuel_supplier ? " · fuel" : ""}
                  {!s.active ? " · inactive" : ""}
                </span>
                {s.active && (
                  <Button
                    type="button"
                    size="default"
                    variant="outline"
                    onClick={async () => {
                      setError(null);
                      const supabase = createClient();
                      const { error: rpcError } = await supabase.rpc("set_supplier_active", {
                        p_organisation_id: orgId,
                        p_supplier_id: s.id,
                        p_active: false,
                      });
                      if (rpcError) setError(rpcError.message);
                      else await refresh();
                    }}
                  >
                    Deactivate
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      )}

      {showCategories && (
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Categories</h2>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={categoryForm.handleSubmit(async (values) => {
            setError(null);
            const supabase = createClient();
            const { error: rpcError } = await supabase.rpc("create_expense_category", {
              p_organisation_id: orgId,
              p_name: values.name,
            });
            if (rpcError) {
              setError(rpcError.message);
              return;
            }
            categoryForm.reset();
            await refresh();
          })}
        >
          <Input placeholder="e.g. Electricity, Salaries" className="min-w-[12rem] flex-1" {...categoryForm.register("name")} />
          <Button type="submit" variant="outline" disabled={categoryForm.formState.isSubmitting}>
            Add category
          </Button>
        </form>
        {categories.length > 0 && (
          <p className="text-xs text-gray-500">{categories.map((c) => c.name).join(" · ")}</p>
        )}
      </section>
      )}

      {showExpenses && (
      <>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Record expense</h2>
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={expenseForm.handleSubmit(async (values) => {
            setError(null);
            const supabase = createClient();
            const { error: rpcError } = await supabase.rpc("record_expense", {
              p_organisation_id: orgId,
              p_title: values.title,
              p_amount: Number(values.amount),
              p_station_id: values.stationId || undefined,
              p_supplier_id: values.supplierId || undefined,
              p_category_id: values.categoryId || undefined,
              p_expense_date: values.expenseDate || undefined,
              p_description: values.description || undefined,
              p_receipt_reference: values.receiptReference || undefined,
            });
            if (rpcError) {
              setError(rpcError.message);
              return;
            }
            expenseForm.reset({
              title: "",
              amount: "",
              stationId: focusStationId ?? "",
              supplierId: "",
              categoryId: categories[0]?.id ?? "",
              expenseDate: new Date().toISOString().slice(0, 10),
            });
            await refresh();
          })}
        >
          <Input placeholder="Title" className="sm:col-span-2" {...expenseForm.register("title")} />
          <Input placeholder="Amount (KES)" {...expenseForm.register("amount")} />
          <Input type="date" {...expenseForm.register("expenseDate")} />
          {focusStationId ? (
            <input type="hidden" {...expenseForm.register("stationId")} value={focusStationId} />
          ) : (
            <select className="h-10 rounded-md border border-input bg-muted/40 px-2 text-sm text-foreground" {...expenseForm.register("stationId")}>
              <option value="">All stations / head office</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <select className="h-10 rounded-md border px-2 text-sm" {...expenseForm.register("categoryId")}>
            <option value="">Uncategorised</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="h-10 rounded-md border px-2 text-sm sm:col-span-2" {...expenseForm.register("supplierId")}>
            <option value="">No supplier</option>
            {suppliers.filter((s) => s.active).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <Input placeholder="Receipt / invoice no." {...expenseForm.register("receiptReference")} />
          <Input placeholder="Notes (optional)" {...expenseForm.register("description")} />
          <Button type="submit" className="bg-brand text-white sm:col-span-2" disabled={expenseForm.formState.isSubmitting}>
            Submit for approval
          </Button>
        </form>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Recent expenses</h2>
        {visibleExpenses.length === 0 ? (
          <p className="text-sm text-muted-foreground">No expenses recorded yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {visibleExpenses.map((e) => (
              <li key={e.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {e.title} — {e.amount} KES
                    </p>
                    <p className="text-xs text-gray-500">
                      {e.expense_date} · {STATUS_LABEL[e.status] ?? e.status}
                      {e.station_name ? ` · ${e.station_name}` : ""}
                      {e.category_name ? ` · ${e.category_name}` : ""}
                      {e.supplier_name ? ` · ${e.supplier_name}` : ""}
                      {e.receipt_reference ? ` · ref ${e.receipt_reference}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {e.status === "pending" && (
                      <>
                        <Button
                          type="button"
                          size="default"
                          className="bg-brand text-white"
                          disabled={busyId === e.id}
                          onClick={() =>
                            runExpenseAction(e.id, async () => {
                              const supabase = createClient();
                              const { error: rpcError } = await supabase.rpc("approve_expense", {
                                p_organisation_id: orgId,
                                p_expense_id: e.id,
                              });
                              if (rpcError) setError(rpcError.message);
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="default"
                          variant="outline"
                          disabled={busyId === e.id}
                          onClick={() =>
                            runExpenseAction(e.id, async () => {
                              const supabase = createClient();
                              const { error: rpcError } = await supabase.rpc("reject_expense", {
                                p_organisation_id: orgId,
                                p_expense_id: e.id,
                                p_reason: "Rejected from web",
                              });
                              if (rpcError) setError(rpcError.message);
                            })
                          }
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {e.status === "approved" && (
                      <Button
                        type="button"
                        size="default"
                        variant="outline"
                        disabled={busyId === e.id}
                        onClick={() =>
                          runExpenseAction(e.id, async () => {
                            const supabase = createClient();
                            const { error: rpcError } = await supabase.rpc("mark_expense_paid", {
                              p_organisation_id: orgId,
                              p_expense_id: e.id,
                              p_payment_method: "bank",
                            });
                            if (rpcError) setError(rpcError.message);
                          })
                        }
                      >
                        Mark paid
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      </>
      )}
    </div>
  );
}