import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  CustomerStatementDocument,
  type CustomerStatementData,
} from "@/components/credit/customer-statement-document";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; stationId: string; customerId: string }> };

export default async function StationCustomerStatementPage({ params }: Props) {
  const { orgId, stationId, customerId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const [{ data: station }, { data: org }, { data: customer }] = await Promise.all([
    supabase
      .from("stations")
      .select("id, name, station_code")
      .eq("id", stationId)
      .eq("organisation_id", orgId)
      .maybeSingle(),
    supabase.from("organisations").select("name, contact_email").eq("id", orgId).maybeSingle(),
    supabase
      .from("customers")
      .select("id, name, customer_number, credit_status, credit_limit, phone, payment_terms")
      .eq("id", customerId)
      .eq("organisation_id", orgId)
      .maybeSingle(),
  ]);

  if (!station || !customer) notFound();

  const [{ data: balanceRow }, { data: ledger }] = await Promise.all([
    supabase.from("customer_balances").select("balance").eq("customer_id", customerId).maybeSingle(),
    supabase
      .from("customer_ledger_entries")
      .select("id, entry_type, amount, created_at")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const statementDate = new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());

  const data: CustomerStatementData = {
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
    orgContactEmail: org?.contact_email ?? null,
    statementDate,
    ledger: (ledger ?? []).map((row) => ({
      id: row.id,
      entry_type: row.entry_type,
      amount: String(row.amount),
      created_at: row.created_at,
    })),
  };

  return (
    <div className="space-y-4">
      <p className="no-print text-sm">
        <Link
          href={`/dashboard/org/${orgId}/stations/${stationId}/reports`}
          className="font-medium text-[#2f6fed] hover:underline"
        >
          ← Back to Reports
        </Link>
      </p>
      <CustomerStatementDocument data={data} />
    </div>
  );
}