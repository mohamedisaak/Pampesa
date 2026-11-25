import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; customerId: string }> };

export default async function CustomerStatementPage({ params }: Props) {
  const { orgId, customerId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: customer, error } = await supabase
    .from("customers")
    .select("id, name, customer_number, credit_status, credit_limit")
    .eq("id", customerId)
    .eq("organisation_id", orgId)
    .maybeSingle();
  if (error || !customer) notFound();

  const [{ data: balanceRow }, { data: ledger }] = await Promise.all([
    supabase
      .from("customer_balances")
      .select("balance")
      .eq("customer_id", customerId)
      .maybeSingle(),
    supabase
      .from("customer_ledger_entries")
      .select("id, entry_type, amount, created_at, shift_id, employee_id")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const balance = balanceRow?.balance != null ? String(balanceRow.balance) : "0.00";

  return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>
              {customer.name} ({customer.customer_number})
            </CardTitle>
            <CardDescription>
              Status {customer.credit_status} · Balance {balance} KES · Limit {customer.credit_limit} KES
            </CardDescription>
          </CardHeader>
          <CardContent>
            <h2 className="mb-2 text-sm font-semibold">Statement</h2>
            {ledger && ledger.length > 0 ? (
              <ul className="divide-y rounded-lg border text-sm">
                {ledger.map((row) => (
                  <li key={row.id} className="flex justify-between gap-2 p-3">
                    <span>
                      {row.entry_type === "credit_sale" ? "Credit sale" : "Payment"} ·{" "}
                      {new Date(row.created_at).toLocaleString()}
                    </span>
                    <span className={row.entry_type === "credit_sale" ? "text-red-700" : "text-green-700"}>
                      {row.entry_type === "credit_sale" ? "+" : "-"}
                      {row.amount} KES
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500">No ledger entries yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
  );
}