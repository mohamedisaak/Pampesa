import Link from "next/link";
import { Landmark, Pencil, Plus, Wallet } from "lucide-react";
import type { PumpSnapshot } from "@/lib/pump-station";
import { formatKes } from "@/lib/format-money";
import { BlueLink, EmptyState, GhostLink, pumpCard } from "@/components/pump/pump-ui";

export function ChartScreen({ data }: { data: PumpSnapshot }) {
  const groups = [
    {
      title: "Assets",
      rows: [
        ["1001", "Cash in Hand", 0],
        ["1002", "Bank Accounts", 0],
        ["1003", "Accounts Receivable (Customers)", data.receivable],
        ["1004", "Fuel Stock / Inventory", data.stockValue],
      ],
    },
    {
      title: "Liabilities",
      rows: [
        ["2001", "Accounts Payable (Suppliers)", data.payable],
      ],
    },
    {
      title: "Equity",
      rows: [
        ["5001", "Owner Capital", 0],
        ["9001", "Opening Balance Equity", Math.max(0, data.receivable + data.stockValue - data.payable - data.monthSales)],
      ],
    },
    {
      title: "Income",
      rows: [
        ["3001", "Sales Revenue", data.monthSales],
        ["3002", "Other Income", 0],
      ],
    },
    {
      title: "Expenses",
      rows: [
        ["4001", "Cost of Goods / Purchases", data.purchases.reduce((s, p) => s + p.amount, 0)],
        ["4010", "Miscellaneous Expense", data.expenseRows.filter((e) => e.status !== "rejected").reduce((s, e) => s + Number(e.amount), 0)],
      ],
    },
  ] as const;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Chart of accounts</h1>
        <p className="text-sm text-slate-500">Accounts that hold this station’s balances</p>
      </div>
      {groups.map((group) => (
        <section key={group.title} className={pumpCard + " overflow-hidden"}>
          <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">{group.title}</h2>
          <ul className="divide-y divide-slate-100">
            {group.rows.map(([code, name, amount]) => (
              <li key={code} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <p className="text-slate-700">
                  <span className="mr-3 text-slate-400">{code}</span>
                  {name}
                </p>
                <p className="flex items-center gap-3 font-medium text-slate-900">
                  <span className="text-[11px] font-normal text-slate-400">System</span>
                  {formatKes(amount)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function LedgerScreen({ data }: { data: PumpSnapshot }) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Account ledger</h1>
        <p className="text-sm text-slate-500">Movements posted from sales and expenses</p>
      </div>
      <section className={pumpCard + " overflow-hidden"}>
        {data.ledger.length === 0 ? (
          <EmptyState icon={<Wallet className="h-10 w-10" />} title="No ledger entries yet" />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-2 font-medium">Date</th>
                <th className="px-4 py-2 font-medium">Account</th>
                <th className="px-4 py-2 font-medium">Memo</th>
                <th className="px-4 py-2 text-right font-medium">Debit</th>
                <th className="px-4 py-2 text-right font-medium">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.ledger.map((line) => (
                <tr key={line.id}>
                  <td className="px-4 py-3 text-slate-500">{line.date}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{line.account}</td>
                  <td className="px-4 py-3 text-slate-500">{line.memo}</td>
                  <td className="px-4 py-3 text-right">{line.debit ? formatKes(line.debit) : ""}</td>
                  <td className="px-4 py-3 text-right">{line.credit ? formatKes(line.credit) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

export function CashScreen({ data }: { data: PumpSnapshot }) {
  const accounts = [
    { name: "Cash", detail: "Cash in hand", kind: "Cash", balance: 0 },
    { name: "M-Pesa", detail: "Till collections", kind: "Cash", balance: 0 },
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Cash / Bank</h1>
          <p className="text-sm text-slate-500">Cash and bank accounts, with deposits and withdrawals</p>
        </div>
        <div className="flex gap-2">
          <GhostLink href={`${data.basePath}/ledger`}>Transfer</GhostLink>
          <BlueLink href={`${data.basePath}/shifts`}>
            <Plus className="h-4 w-4" /> Add account
          </BlueLink>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {accounts.map((account) => (
          <article key={account.name} className={pumpCard + " p-4"}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Wallet className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{account.name}</p>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">{account.detail}</p>
                </div>
              </div>
              <Pencil className="h-4 w-4 text-slate-300" />
            </div>
            <p className="mt-4 text-xs text-slate-400">Balance</p>
            <div className="flex items-end justify-between">
              <p className="text-2xl font-semibold text-slate-900">{formatKes(account.balance)}</p>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">{account.kind}</span>
            </div>
            <div className="mt-4 flex gap-2">
              <Link href={`${data.basePath}/shifts`} className="flex-1 rounded-lg bg-slate-50 py-2 text-center text-sm font-medium text-[#2f6fed]">
                New transaction
              </Link>
              <Link href={`${data.basePath}/ledger`} className="rounded-lg px-3 py-2 text-sm text-slate-500">
                Transactions
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function BalanceScreen({ data }: { data: PumpSnapshot }) {
  const assets = data.receivable + data.stockValue;
  const liabilities = data.payable;
  const equity = assets - liabilities;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Balance sheet</h1>
          <p className="text-sm text-slate-500">What you own and what you owe</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">Balanced</span>
      </div>
      <p className="text-sm text-slate-500">As at {data.today.split("-").reverse().join("/")}</p>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={pumpCard + " p-4"}>
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Assets</h2>
          <Line label="Cash in Hand" amount={0} />
          <Line label="Bank Accounts" amount={0} />
          <Line label="Accounts Receivable (Customers)" amount={data.receivable} />
          <Line label="Fuel Stock / Inventory" amount={data.stockValue} />
          <Line label="Total assets" amount={assets} strong tone="green" />
        </section>
        <div className="space-y-3">
          <section className={pumpCard + " p-4"}>
            <h2 className="mb-3 text-sm font-semibold text-slate-800">Liabilities</h2>
            <Line label="Accounts Payable (Suppliers)" amount={data.payable} />
            <Line label="Liabilities" amount={liabilities} strong tone="red" />
          </section>
          <section className={pumpCard + " p-4"}>
            <h2 className="mb-3 text-sm font-semibold text-slate-800">Equity</h2>
            <Line label="Owner Capital" amount={0} />
            <Line label="Retained earnings" amount={equity} />
            <Line label="Equity" amount={equity} strong />
          </section>
          <section className={pumpCard + " flex items-center justify-between p-4"}>
            <p className="text-sm font-medium text-slate-700">Total liabilities and equity</p>
            <p className="font-semibold text-slate-900">{formatKes(liabilities + equity)}</p>
          </section>
        </div>
      </div>
    </div>
  );
}

export function ProfitScreen({ data }: { data: PumpSnapshot }) {
  const cogs = data.purchases.reduce((sum, row) => sum + row.amount, 0);
  const opex = data.monthExpenses;
  const gross = data.monthSales - cogs;
  const net = gross - opex;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Profit and loss</h1>
        <p className="text-sm text-slate-500">Income and costs this month</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={pumpCard + " p-4"}>
          <h2 className="mb-3 text-sm font-semibold text-emerald-700">Income</h2>
          <Line label="Sales revenue" amount={data.monthSales} />
          <Line label="Total income" amount={data.monthSales} strong tone="green" />
        </section>
        <section className={pumpCard + " p-4"}>
          <h2 className="mb-3 text-sm font-semibold text-rose-600">Expenses</h2>
          <Line label="Cost of goods / purchases" amount={cogs} />
          {data.expenseByCategory.length === 0 ? <Line label="Operating expenses" amount={opex} /> : null}
          {data.expenseByCategory.map((row) => (
            <Line key={row.name} label={row.name} amount={row.amount} />
          ))}
          <Line label="Total expenses" amount={cogs + opex} strong tone="red" />
        </section>
      </div>
      <section className={pumpCard + " flex items-center justify-between p-4"}>
        <p className="font-medium text-slate-800">Net profit</p>
        <p className={net >= 0 ? "text-lg font-semibold text-emerald-600" : "text-lg font-semibold text-rose-500"}>{formatKes(net)}</p>
      </section>
    </div>
  );
}

export function TrialScreen({ data }: { data: PumpSnapshot }) {
  const cogs = data.purchases.reduce((sum, row) => sum + row.amount, 0);
  const expenses = data.expenseRows.filter((e) => e.status !== "rejected").reduce((sum, e) => sum + Number(e.amount), 0);
  const debits = [
    ["1003 Accounts Receivable", data.receivable],
    ["1004 Fuel Stock", data.stockValue],
    ["4001 Cost of Goods / Purchases", cogs],
    ["4010 Expenses", expenses],
  ] as const;
  const credits = [
    ["2001 Accounts Payable", data.payable],
    ["3001 Sales Revenue", data.monthSales],
  ] as const;
  const debitTotal = debits.reduce((s, r) => s + r[1], 0);
  const creditTotal = credits.reduce((s, r) => s + r[1], 0);
  const plug = debitTotal - creditTotal;
  const creditRows = plug >= 0 ? [...credits, ["Equity", plug] as const] : credits;
  const debitRows = plug < 0 ? [...debits, ["Equity", -plug] as const] : debits;
  const left = debitRows.reduce((s, r) => s + r[1], 0);
  const right = creditRows.reduce((s, r) => s + r[1], 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Trial balance</h1>
          <p className="text-sm text-slate-500">Debit and credit of every account</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">Balanced</span>
      </div>
      <p className="text-sm text-slate-500">As at {data.today.split("-").reverse().join("/")}</p>
      <section className={pumpCard + " overflow-hidden"}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Account name</th>
              <th className="px-4 py-3 text-right font-medium">Debit</th>
              <th className="px-4 py-3 text-right font-medium">Credit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {debitRows.map(([name, amount]) => (
              <tr key={name}>
                <td className="px-4 py-3 text-slate-700">{name}</td>
                <td className="px-4 py-3 text-right">{formatKes(amount)}</td>
                <td />
              </tr>
            ))}
            {creditRows.map(([name, amount]) => (
              <tr key={`c-${name}`}>
                <td className="px-4 py-3 text-slate-700">{name}</td>
                <td />
                <td className="px-4 py-3 text-right">{formatKes(amount)}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="px-4 py-3">Total</td>
              <td className="px-4 py-3 text-right">{formatKes(left)}</td>
              <td className="px-4 py-3 text-right">{formatKes(right)}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Line({
  label,
  amount,
  strong,
  tone,
}: {
  label: string;
  amount: number;
  strong?: boolean;
  tone?: "green" | "red";
}) {
  const color = tone === "green" ? "text-emerald-600" : tone === "red" ? "text-rose-500" : "text-slate-900";
  return (
    <div className={`flex items-center justify-between py-1.5 text-sm ${strong ? "mt-2 border-t border-slate-100 pt-2 font-semibold" : ""}`}>
      <span className="text-slate-600">{label}</span>
      <span className={color}>{formatKes(amount)}</span>
    </div>
  );
}

export function TeamScreen({ data }: { data: PumpSnapshot }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Team</h1>
          <p className="text-sm text-slate-500">Staff and users who can log in</p>
        </div>
        <BlueLink href={`${data.basePath}/settings#employees`}>
          <Plus className="h-4 w-4" /> Add member
        </BlueLink>
      </div>
      <section className={pumpCard + " divide-y divide-slate-100"}>
        {data.employees.length === 0 ? (
          <EmptyState icon={<Landmark className="h-10 w-10" />} title="No team members yet" />
        ) : (
          data.employees.map((person) => (
            <div key={person.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                  {person.name.slice(0, 1)}
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {person.name}{" "}
                    {person.canLogin ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Can log in</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-slate-400">
                    {person.number}
                    {person.phone ? ` · ${person.phone}` : ""}
                    {person.email ? ` · ${person.email}` : ""}
                  </p>
                </div>
              </div>
              <GhostLink href={`${data.basePath}/settings#employees`}>Edit</GhostLink>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export function RolesScreen({ data }: { data: PumpSnapshot }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Roles & permissions</h1>
          <p className="text-sm text-slate-500">Create roles and give module access</p>
        </div>
      </div>
      <section className={pumpCard + " divide-y divide-slate-100"}>
        {data.roles.length === 0 ? (
          <EmptyState icon={<Landmark className="h-10 w-10" />} title="No roles yet" />
        ) : (
          data.roles.map((role) => (
            <div key={role.id} className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-50 text-[#2f6fed]">
                  <Landmark className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {role.name}{" "}
                    {role.system ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">Starter</span> : null}
                    {role.members > 0 ? (
                      <span className="ml-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] text-[#2f6fed]">{role.members} members</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-slate-400">{role.permissions} permissions</p>
                </div>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export function SubscriptionScreen() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Subscription</h1>
        <p className="text-sm text-slate-500">Workspace plan for this station</p>
      </div>
      <section className={pumpCard + " max-w-xl p-5"}>
        <p className="text-sm font-medium text-[#2f6fed]">Active</p>
        <h2 className="mt-1 text-xl font-semibold text-slate-900">Pampesa station workspace</h2>
        <p className="mt-2 text-sm text-slate-500">
          Shifts, nozzles, tanks, credit customers, expenses, and reports are included for this organisation.
        </p>
      </section>
    </div>
  );
}

export function ManualScreen({ basePath }: { basePath: string }) {
  const steps = [
    ["Open a shift", "Assign an attendant, opening cash, and the nozzles they will sell on."],
    ["Record meters", "Capture opening and closing nozzle readings when the shift ends."],
    ["Take payment", "Cash and M-Pesa stay on the shift. Credit sales use a customer account."],
    ["Receive fuel", "Add a delivery on Tanks so stock matches the dip."],
    ["Close the shift", "Reconciliation compares expected cash with the count."],
  ];
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">User manual</h1>
        <p className="text-sm text-slate-500">How a station day runs in Pampesa</p>
      </div>
      <section className={pumpCard + " divide-y divide-slate-100"}>
        {steps.map(([title, body], index) => (
          <div key={title} className="px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">{index + 1}. {title}</p>
            <p className="text-sm text-slate-500">{body}</p>
          </div>
        ))}
      </section>
      <GhostLink href={`${basePath}/shifts`}>Go to shifts</GhostLink>
    </div>
  );
}

export function HelpScreen() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900">Help & support</h1>
        <p className="text-sm text-slate-500">When something on the station does not add up</p>
      </div>
      <section className={pumpCard + " space-y-2 p-5 text-sm text-slate-600"}>
        <p>Check the shift is still open before editing meters or till amounts.</p>
        <p>Credit customers have to be approved before a shift can sell to them.</p>
        <p>Tank stock changes when you receive a delivery or close a reconciled shift.</p>
      </section>
    </div>
  );
}
