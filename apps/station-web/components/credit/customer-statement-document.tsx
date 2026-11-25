"use client";

import { useMemo } from "react";
import { Fuel } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatKes } from "@/lib/format-money";

export type StatementLedgerRow = {
  id: string;
  entry_type: string;
  amount: string;
  created_at: string;
};

export type CustomerStatementData = {
  customerName: string;
  customerNumber: string;
  creditStatus: string;
  creditLimit: string;
  balance: string;
  paymentTerms: string | null;
  phone: string | null;
  stationName: string;
  stationCode: string;
  orgName: string;
  orgContactEmail?: string | null;
  statementDate: string;
  ledger: StatementLedgerRow[];
};

function formatStatementDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-KE", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function statementReference(customerNumber: string) {
  const slug = customerNumber.replace(/\s+/g, "").toUpperCase();
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `STM-${slug}-${y}${m}`;
}

export function CustomerStatementDocument({ data }: { data: CustomerStatementData }) {
  const balanceNum = Number(data.balance);
  const hasBalance = Number.isFinite(balanceNum) && balanceNum > 0;
  const ref = useMemo(() => statementReference(data.customerNumber), [data.customerNumber]);

  const periodLabel = useMemo(() => {
    if (data.ledger.length === 0) return "No activity on account";
    const sorted = [...data.ledger].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    const from = formatStatementDate(sorted[0].created_at);
    const to = formatStatementDate(sorted[sorted.length - 1].created_at);
    return from === to ? from : `${from} — ${to}`;
  }, [data.ledger]);

  const mailtoHref = useMemo(() => {
    const subject = encodeURIComponent(`Statement ${ref} — ${data.customerName}`);
    const body = encodeURIComponent(
      `Dear ${data.customerName},\n\n` +
        `Please find your account statement from ${data.orgName}.\n\n` +
        `Statement ref: ${ref}\n` +
        `Account: ${data.customerNumber}\n` +
        `Balance due: ${data.balance} KES\n` +
        `Statement date: ${data.statementDate}\n` +
        `Period: ${periodLabel}\n\n` +
        `${data.paymentTerms ? `Payment terms: ${data.paymentTerms}\n\n` : ""}` +
        `Please contact us to arrange payment.\n`
    );
    const to = data.phone ? encodeURIComponent(data.phone.replace(/\s/g, "")) : "";
    return to ? `mailto:${to}?subject=${subject}&body=${body}` : `mailto:?subject=${subject}&body=${body}`;
  }, [data, ref, periodLabel]);

  const ledgerForPrint = useMemo(
    () =>
      [...data.ledger].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [data.ledger]
  );

  return (
    <div className="customer-statement mx-auto max-w-[210mm]">
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <Button type="button" className="bg-brand text-white" onClick={() => window.print()}>
          Download / print PDF
        </Button>
        <Button type="button" variant="outline" asChild>
          <a href={mailtoHref}>Email customer</a>
        </Button>
      </div>

      <div className="statement-print-root relative bg-white text-slate-900">
        <article className="statement-sheet relative min-h-[277mm] overflow-hidden rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:min-h-0 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <div
            className="statement-watermark pointer-events-none absolute inset-0 flex items-center justify-center"
            aria-hidden
          >
            <span className="select-none text-[72px] font-bold uppercase tracking-[0.35em] text-slate-200/40">
              Statement
            </span>
          </div>

          <header className="relative z-[1] flex items-start justify-between gap-6 border-b-2 border-slate-800 pb-5">
            <div className="flex gap-3">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-[#f97316] text-white">
                <Fuel className="h-7 w-7" strokeWidth={2.25} />
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">{data.orgName}</p>
                <p className="text-sm font-medium text-slate-600">{data.stationName}</p>
                <p className="text-xs text-slate-500">Station code: {data.stationCode}</p>
                {data.orgContactEmail ? (
                  <p className="text-xs text-slate-500">{data.orgContactEmail}</p>
                ) : null}
              </div>
            </div>
            <div className="text-right text-sm">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#2f6fed]">Account statement</p>
              <p className="mt-2 text-xs text-slate-500">Statement date</p>
              <p className="font-semibold text-slate-900">{data.statementDate}</p>
              <p className="mt-2 text-xs text-slate-500">Reference</p>
              <p className="font-mono text-xs font-semibold text-slate-800">{ref}</p>
            </div>
          </header>

          <section className="relative z-[1] mt-6 grid gap-6 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 print:border-slate-300 print:bg-white">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Bill to</p>
              <p className="mt-1 text-base font-bold text-slate-900">{data.customerName}</p>
              <dl className="mt-2 space-y-1 text-sm text-slate-700">
                <div className="flex gap-2">
                  <dt className="text-slate-500">Account no.</dt>
                  <dd className="font-medium">{data.customerNumber}</dd>
                </div>
                {data.phone ? (
                  <div className="flex gap-2">
                    <dt className="text-slate-500">Phone</dt>
                    <dd>{data.phone}</dd>
                  </div>
                ) : null}
                {data.paymentTerms ? (
                  <div className="flex gap-2">
                    <dt className="text-slate-500">Terms</dt>
                    <dd>{data.paymentTerms}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
            <div className="rounded-lg border-2 border-slate-800 bg-white p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Amount due</p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{formatKes(balanceNum)}</p>
              <p className="text-xs text-slate-600">Outstanding balance (KES)</p>
              <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <div className="flex justify-between gap-2">
                  <dt>Credit status</dt>
                  <dd className="capitalize">{data.creditStatus}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Credit limit</dt>
                  <dd>{formatKes(Number(data.creditLimit))}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Statement period</dt>
                  <dd className="text-right">{periodLabel}</dd>
                </div>
              </dl>
              {hasBalance ? (
                <p className="mt-3 text-xs font-semibold text-amber-800">Payment is due — please settle this balance.</p>
              ) : null}
            </div>
          </section>

          <section className="relative z-[1] mt-8">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">Particulars of account</h2>
            {ledgerForPrint.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No transactions recorded for this account.</p>
            ) : (
              <table className="statement-table mt-3 w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-800 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2 pr-2">Date</th>
                    <th className="py-2 pr-2">Description</th>
                    <th className="py-2 pr-2 text-right">Debit (KES)</th>
                    <th className="py-2 text-right">Credit (KES)</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerForPrint.map((row) => {
                    const sale = row.entry_type === "credit_sale";
                    const amt = Number(row.amount);
                    const display = Number.isFinite(amt)
                      ? amt.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                      : row.amount;
                    return (
                      <tr key={row.id} className="border-b border-slate-200">
                        <td className="py-2.5 pr-2 text-slate-700">{formatStatementDate(row.created_at)}</td>
                        <td className="py-2.5 pr-2 text-slate-800">
                          {sale ? "Credit fuel sale" : "Payment received"}
                        </td>
                        <td className="py-2.5 pr-2 text-right tabular-nums text-slate-900">
                          {sale ? display : "—"}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-slate-900">{sale ? "—" : display}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-800 font-semibold">
                    <td colSpan={2} className="py-3 text-right text-slate-700">
                      Closing balance
                    </td>
                    <td colSpan={2} className="py-3 text-right text-lg tabular-nums text-slate-900">
                      {formatKes(balanceNum)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </section>

          <footer className="relative z-[1] mt-10 border-t border-slate-200 pt-4 text-[10px] leading-relaxed text-slate-500">
            <p>
              This statement summarises credit sales and payments on your account with {data.orgName}. It is not a tax
              invoice. For queries, contact {data.stationName}
              {data.orgContactEmail ? ` at ${data.orgContactEmail}` : ""}.
            </p>
            <p className="mt-1">Generated by Pampesa · {ref}</p>
          </footer>
        </article>
      </div>
    </div>
  );
}