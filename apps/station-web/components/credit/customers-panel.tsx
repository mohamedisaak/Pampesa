"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { customerNameSchema, customerNumberSchema, kenyanPhoneSchema, moneySchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

export type CustomerRow = {
  id: string;
  customer_number: string;
  name: string;
  phone: string | null;
  credit_status: string;
  credit_limit: string;
  balance: string;
};

const createSchema = z.object({
  name: customerNameSchema,
  customerNumber: customerNumberSchema,
  phone: z.union([z.literal(""), kenyanPhoneSchema]),
  creditLimit: z.union([z.literal(""), moneySchema]),
});

const paymentSchema = z.object({
  amount: moneySchema,
  method: z.enum(["cash", "m_pesa", "other"]),
  note: z.string().max(200).optional(),
});

export function CustomersPanel({
  orgId,
  customers,
  statementBasePath,
}: {
  orgId: string;
  customers: CustomerRow[];
  /** e.g. `/dashboard/org/.../stations/.../credit/customers` (no trailing slash). */
  statementBasePath?: string;
}) {
  const statementHref = (customerId: string) =>
    statementBasePath
      ? `${statementBasePath}/${customerId}`
      : `/dashboard/org/${orgId}/credit/customers/${customerId}`;
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [receiving, setReceiving] = useState<CustomerRow | null>(null);

  const form = useForm<z.infer<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: "", customerNumber: "", phone: "", creditLimit: "" },
  });

  const payForm = useForm<z.infer<typeof paymentSchema>>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: "", method: "cash", note: "" },
  });

  async function refresh() {
    router.refresh();
  }

  const visible = customers.filter((c) => {
    const hay = `${c.name} ${c.phone ?? ""} ${c.customer_number}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });
  const receivable = customers.reduce((sum, c) => sum + Math.max(0, Number(c.balance) || 0), 0);

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Customers</h1>
          <p className="text-sm text-slate-500">Buyers and what they owe</p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2f6fed] px-3 text-sm font-medium text-white"
        >
          + Add customer
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xl font-semibold text-slate-900">{customers.length}</p>
          <p className="text-sm text-slate-500">Customers</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xl font-semibold text-slate-900">
            KSh {receivable.toLocaleString("en-KE", { maximumFractionDigits: 2 })}
          </p>
          <p className="text-sm text-slate-500">Total receivable</p>
        </div>
      </div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search customer or phone"
        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#2f6fed]"
      />
      <section className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-400">No customers yet.</p>
        ) : (
          visible.map((c) => {
            const balance = Number(c.balance) || 0;
            return (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                    {c.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-400">{c.phone || "No phone"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={
                      balance > 0
                        ? "text-sm font-semibold text-rose-500"
                        : balance < 0
                          ? "text-sm font-semibold text-emerald-600"
                          : "text-sm text-slate-400"
                    }
                  >
                    {balance > 0
                      ? `KSh ${balance.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`
                      : balance < 0
                        ? `KSh ${Math.abs(balance).toLocaleString("en-KE")} Advance`
                        : "Clear"}
                  </span>
                  {c.credit_status === "pending" ? (
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      onClick={async () => {
                        setError(null);
                        const supabase = createClient();
                        const { error: rpcError } = await supabase.rpc("set_customer_credit_status", {
                          p_organisation_id: orgId,
                          p_customer_id: c.id,
                          p_status: "approved",
                        });
                        if (rpcError) setError(rpcError.message);
                        else await refresh();
                      }}
                    >
                      Approve
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReceiving(c)}
                      className="inline-flex h-8 items-center rounded-lg bg-sky-50 px-2.5 text-xs font-medium text-[#2f6fed]"
                    >
                      Receive
                    </button>
                  )}
                  <Link href={statementHref(c.id)} className="text-xs font-medium text-slate-500">
                    Statement
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </section>

      {adding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            className="w-full max-w-md space-y-2 rounded-2xl bg-white p-5"
            onSubmit={form.handleSubmit(async (values) => {
              setError(null);
              const supabase = createClient();
              const { error: rpcError } = await supabase.rpc("create_customer", {
                p_organisation_id: orgId,
                p_name: values.name,
                p_customer_number: values.customerNumber || undefined,
                p_phone: values.phone || undefined,
                p_credit_limit: values.creditLimit ? Number(values.creditLimit) : undefined,
              });
              if (rpcError) {
                setError(rpcError.message);
                return;
              }
              form.reset();
              setAdding(false);
              await refresh();
            })}
          >
            <h2 className="text-lg font-semibold">Add customer</h2>
            <Input placeholder="Customer name" {...form.register("name")} />
            <Input placeholder="Customer code (optional)" {...form.register("customerNumber")} />
            <Input placeholder="Phone +2547…" {...form.register("phone")} />
            <Input placeholder="Credit limit KES" {...form.register("creditLimit")} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="h-9 rounded-lg px-3 text-sm" onClick={() => setAdding(false)}>
                Cancel
              </button>
              <Button type="submit" variant="blue" disabled={form.formState.isSubmitting}>
                Save
              </Button>
            </div>
          </form>
        </div>
      )}

      {receiving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            className="w-full max-w-md space-y-2 rounded-2xl bg-white p-5"
            onSubmit={payForm.handleSubmit(async (values) => {
              setError(null);
              const supabase = createClient();
              const { error: rpcError } = await supabase.rpc("record_customer_payment", {
                p_organisation_id: orgId,
                p_customer_id: receiving.id,
                p_amount: Number(values.amount),
                p_payment_method: values.method,
                p_note: values.note?.trim() || undefined,
              });
              if (rpcError) {
                setError(rpcError.message);
                return;
              }
              payForm.reset({ amount: "", method: "cash", note: "" });
              setReceiving(null);
              await refresh();
            })}
          >
            <h2 className="text-lg font-semibold">Receive payment</h2>
            <p className="text-sm text-slate-500">{receiving.name}</p>
            <Input placeholder="Amount" {...payForm.register("amount")} />
            <select className="h-10 w-full rounded-md border px-3 text-sm" {...payForm.register("method")}>
              <option value="cash">Cash</option>
              <option value="m_pesa">M-Pesa</option>
              <option value="other">Other</option>
            </select>
            <Input placeholder="Note (optional)" {...payForm.register("note")} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="h-9 rounded-lg px-3 text-sm" onClick={() => setReceiving(null)}>
                Cancel
              </button>
              <Button type="submit" variant="blue" disabled={payForm.formState.isSubmitting}>
                Receive
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
