"use client";

import { useMemo, useState } from "react";
import { z } from "zod";
import { fuelPriceSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pumpCard } from "@/components/pump/pump-ui";
import { createClient } from "@/lib/supabase/client";

export type MoneyLocation = {
  id: string;
  kind: "cash" | "mpesa_till" | "bank";
  label: string;
  till_number: string | null;
  bank_name: string | null;
  account_number: string | null;
  machine_id: string | null;
  auto_settles_to_bank: boolean;
  auto_settle_bank_location_id: string | null;
  balance_kes: string;
};

type Machine = { id: string; machine_number: string; name: string | null };

type SavedTill = {
  clientKey: string;
  tillNumber: string;
  label: string;
  machineId: string;
  openingBalance: string;
  autoSettles: boolean;
  autoSettleBankClientKey: string;
};

type SavedBank = {
  clientKey: string;
  bankName: string;
  accountNumber: string;
  label: string;
  openingBalance: string;
};

const emptyTillDraft = (): Omit<SavedTill, "clientKey"> => ({
  tillNumber: "",
  label: "",
  machineId: "",
  openingBalance: "0",
  autoSettles: false,
  autoSettleBankClientKey: "",
});

const emptyBankDraft = (): Omit<SavedBank, "clientKey"> => ({
  bankName: "",
  accountNumber: "",
  label: "",
  openingBalance: "0",
});

function nextClientKey(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

type Props = {
  orgId: string;
  stationId: string;
  locations: MoneyLocation[];
  machines?: Machine[];
  mode: "setup" | "manage";
  onSetupSaved?: () => void;
};

function formatKes(value: string | number) {
  const n = Number(value);
  if (Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(n);
}

export function StationMoneyLocationsPanel({
  orgId,
  stationId,
  locations: initialLocations,
  machines = [],
  mode,
  onSetupSaved,
}: Props) {
  const cash = initialLocations.find((l) => l.kind === "cash");
  const tills = initialLocations.filter((l) => l.kind === "mpesa_till");
  const banks = initialLocations.filter((l) => l.kind === "bank");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locations, setLocations] = useState(initialLocations);

  // Setup form state
  const [cashOpening, setCashOpening] = useState(cash?.balance_kes ?? "0");
  const [savedTills, setSavedTills] = useState<SavedTill[]>(
    tills.map((t) => ({
      clientKey: t.id,
      tillNumber: t.till_number ?? "",
      label: t.label,
      machineId: t.machine_id ?? "",
      openingBalance: t.balance_kes,
      autoSettles: t.auto_settles_to_bank,
      autoSettleBankClientKey: "",
    }))
  );
  const [tillDraft, setTillDraft] = useState(emptyTillDraft);
  const [savedBanks, setSavedBanks] = useState<SavedBank[]>(
    banks.map((b) => ({
      clientKey: b.id,
      bankName: b.bank_name ?? "",
      accountNumber: b.account_number ?? "",
      label: b.label,
      openingBalance: b.balance_kes,
    }))
  );
  const [bankDraft, setBankDraft] = useState(emptyBankDraft);

  function machineLabel(machineId: string) {
    if (!machineId) return null;
    const m = machines.find((x) => x.id === machineId);
    return m ? m.name || `Machine ${m.machine_number}` : null;
  }

  function bankLabel(clientKey: string) {
    const b = savedBanks.find((x) => x.clientKey === clientKey);
    if (!b) return null;
    return b.label.trim() || b.bankName;
  }

  function addBankToList() {
    setError(null);
    const name = bankDraft.bankName.trim();
    if (!name) {
      setError("Enter a bank name before adding");
      return;
    }
    setSavedBanks((prev) => [
      ...prev,
      {
        clientKey: nextClientKey("bank"),
        bankName: name,
        accountNumber: bankDraft.accountNumber.trim(),
        label: bankDraft.label.trim(),
        openingBalance: bankDraft.openingBalance || "0",
      },
    ]);
    setBankDraft(emptyBankDraft());
  }

  function addTillToList() {
    setError(null);
    const number = tillDraft.tillNumber.trim();
    if (!number) {
      setError("Enter a till number before adding");
      return;
    }
    if (savedTills.some((t) => t.tillNumber === number)) {
      setError("That till number is already listed");
      return;
    }
    if (tillDraft.autoSettles && !tillDraft.autoSettleBankClientKey && savedBanks.length > 0) {
      setError("Choose which bank receives automatic settlements");
      return;
    }
    setSavedTills((prev) => [
      ...prev,
      {
        clientKey: nextClientKey("till"),
        tillNumber: number,
        label: tillDraft.label.trim(),
        machineId: tillDraft.machineId,
        openingBalance: tillDraft.openingBalance || "0",
        autoSettles: tillDraft.autoSettles,
        autoSettleBankClientKey: tillDraft.autoSettleBankClientKey,
      },
    ]);
    setTillDraft(emptyTillDraft());
  }

  // Transfer form
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [overrideAutoSettle, setOverrideAutoSettle] = useState(false);
  const [editingLocations, setEditingLocations] = useState(false);

  const activeLocations = useMemo(() => locations.filter((l) => l.kind !== "cash" || true), [locations]);

  const fromLocation = locations.find((l) => l.id === fromId);
  const showAutoSettleOverride =
    fromLocation?.kind === "mpesa_till" &&
    fromLocation.auto_settles_to_bank &&
    (locations.find((l) => l.id === toId)?.kind === "bank" ||
      locations.find((l) => l.id === toId)?.id === fromLocation.auto_settle_bank_location_id);

  async function saveSetup() {
    setError(null);
    setBusy(true);
    const schema = z.object({
      cash: fuelPriceSchema,
      tills: z.array(
        z.object({
          tillNumber: z.string().trim().min(1, "Till number required"),
        })
      ),
      banks: z.array(
        z.object({
          bankName: z.string().trim().min(1, "Bank name required"),
        })
      ),
    });

    const tillsToSave = [...savedTills];
    if (tillDraft.tillNumber.trim()) {
      tillsToSave.push({
        clientKey: nextClientKey("till"),
        ...tillDraft,
        tillNumber: tillDraft.tillNumber.trim(),
        label: tillDraft.label.trim(),
      });
    }
    const banksToSave = [...savedBanks];
    if (bankDraft.bankName.trim()) {
      banksToSave.push({
        clientKey: nextClientKey("bank"),
        ...bankDraft,
        bankName: bankDraft.bankName.trim(),
        accountNumber: bankDraft.accountNumber.trim(),
        label: bankDraft.label.trim(),
      });
    }

    const parse = schema.safeParse({
      cash: cashOpening || "0",
      tills: tillsToSave,
      banks: banksToSave,
    });
    if (!parse.success) {
      setBusy(false);
      setError(parse.error.errors[0]?.message ?? "Check your entries");
      return;
    }

    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("save_station_money_locations", {
      p_organisation_id: orgId,
      p_station_id: stationId,
      p_cash_opening_balance_kes: Number(cashOpening || 0),
      p_mpesa_tills: tillsToSave.map((t) => ({
        client_key: t.clientKey,
        till_number: t.tillNumber.trim(),
        label: t.label.trim() || null,
        machine_id: t.machineId || null,
        opening_balance_kes: Number(t.openingBalance || 0),
        auto_settles_to_bank: t.autoSettles,
        auto_settle_bank_client_key: t.autoSettleBankClientKey || null,
      })),
      p_banks: banksToSave.map((b) => ({
        client_key: b.clientKey,
        bank_name: b.bankName.trim(),
        account_number: b.accountNumber.trim() || null,
        label: b.label.trim() || null,
        opening_balance_kes: Number(b.openingBalance || 0),
      })),
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    if (mode === "manage") {
      const refresh = await supabase
        .from("station_money_locations")
        .select(
          "id, kind, label, till_number, bank_name, account_number, machine_id, auto_settles_to_bank, auto_settle_bank_location_id, balance_kes"
        )
        .eq("station_id", stationId)
        .eq("active", true)
        .order("kind");
      if (refresh.data) {
        setLocations(refresh.data as MoneyLocation[]);
      }
      setEditingLocations(false);
    }
    onSetupSaved?.();
  }

  async function recordTransfer() {
    setError(null);
    const amt = Number(amount);
    if (!fromId || !toId || !amt || amt <= 0) {
      setError("Choose from, to, and a positive amount");
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("record_money_location_transfer", {
      p_organisation_id: orgId,
      p_station_id: stationId,
      p_from_location_id: fromId,
      p_to_location_id: toId,
      p_amount_kes: amt,
      p_note: note.trim() || null,
      p_shift_id: null,
      p_allow_auto_settle_override: overrideAutoSettle,
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    const refresh = await supabase
      .from("station_money_locations")
      .select(
        "id, kind, label, till_number, bank_name, account_number, machine_id, auto_settles_to_bank, auto_settle_bank_location_id, balance_kes"
      )
      .eq("station_id", stationId)
      .eq("active", true)
      .order("kind");
    if (refresh.data) {
      setLocations(refresh.data as MoneyLocation[]);
    }
    setAmount("");
    setNote("");
    setOverrideAutoSettle(false);
  }

  if (mode === "setup" || editingLocations) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Register where station money lives: <strong>cash in the drawer</strong>,{" "}
          <strong>M-Pesa tills</strong> (one per pump if needed), and <strong>bank accounts</strong>. No API link to
          Safaricom — balances update when you record transfers (e.g. banking cash next day, clearing a till).
        </p>

        <div className={pumpCard + " space-y-3 p-4"}>
          <h3 className="text-sm font-semibold text-slate-800">Cash on hand</h3>
          <label className="block text-xs text-slate-600">Opening cash balance (KES)</label>
          <Input value={cashOpening} onChange={(e) => setCashOpening(e.target.value)} inputMode="decimal" />
        </div>

        <div className={pumpCard + " space-y-3 p-4"}>
          <h3 className="text-sm font-semibold text-slate-800">Bank accounts</h3>
          {savedBanks.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 text-sm">
              {savedBanks.map((b) => (
                <li key={b.clientKey} className="flex items-start justify-between gap-2 px-3 py-2">
                  <div>
                    <p className="font-medium text-slate-900">{b.label.trim() || b.bankName}</p>
                    <p className="text-xs text-slate-500">
                      {b.bankName}
                      {b.accountNumber ? ` · ${b.accountNumber}` : null}
                      {" · "}
                      Opening {formatKes(b.openingBalance)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-red-600"
                    onClick={() => setSavedBanks((prev) => prev.filter((row) => row.clientKey !== b.clientKey))}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No banks added yet.</p>
          )}
          <div className="rounded-lg border border-dashed border-slate-200 p-3 grid gap-2 sm:grid-cols-2">
            <div>
              <label className="text-xs text-slate-600">Bank name</label>
              <Input
                value={bankDraft.bankName}
                onChange={(e) => setBankDraft((d) => ({ ...d, bankName: e.target.value }))}
                placeholder="KCB"
              />
            </div>
            <div>
              <label className="text-xs text-slate-600">Account number</label>
              <Input
                value={bankDraft.accountNumber}
                onChange={(e) => setBankDraft((d) => ({ ...d, accountNumber: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-600">Label (optional)</label>
              <Input
                value={bankDraft.label}
                onChange={(e) => setBankDraft((d) => ({ ...d, label: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-600">Opening balance (KES)</label>
              <Input
                value={bankDraft.openingBalance}
                onChange={(e) => setBankDraft((d) => ({ ...d, openingBalance: e.target.value }))}
                inputMode="decimal"
              />
            </div>
            <Button type="button" variant="outline" size="sm" className="sm:col-span-2 w-fit" onClick={addBankToList}>
              Add bank
            </Button>
          </div>
        </div>

        <div className={pumpCard + " space-y-3 p-4"}>
          <h3 className="text-sm font-semibold text-slate-800">M-Pesa tills</h3>
          {savedTills.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 text-sm">
              {savedTills.map((t) => (
                <li key={t.clientKey} className="flex items-start justify-between gap-2 px-3 py-2">
                  <div>
                    <p className="font-medium text-slate-900">
                      Till {t.tillNumber}
                      {t.label ? ` — ${t.label}` : null}
                    </p>
                    <p className="text-xs text-slate-500">
                      {machineLabel(t.machineId) ? `${machineLabel(t.machineId)} · ` : null}
                      Opening {formatKes(t.openingBalance)}
                      {t.autoSettles ? " · Auto-settles to bank" : null}
                      {t.autoSettles && t.autoSettleBankClientKey
                        ? ` (${bankLabel(t.autoSettleBankClientKey)})`
                        : null}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-red-600"
                    onClick={() => setSavedTills((prev) => prev.filter((row) => row.clientKey !== t.clientKey))}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No tills added yet.</p>
          )}
          <div className="rounded-lg border border-dashed border-slate-200 p-3 space-y-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-600">Till number</label>
                <Input
                  value={tillDraft.tillNumber}
                  onChange={(e) => setTillDraft((d) => ({ ...d, tillNumber: e.target.value }))}
                  placeholder="e.g. 123456"
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">Label (optional)</label>
                <Input
                  value={tillDraft.label}
                  onChange={(e) => setTillDraft((d) => ({ ...d, label: e.target.value }))}
                  placeholder="Pump 1 till"
                />
              </div>
              {machines.length > 0 ? (
                <div>
                  <label className="text-xs text-slate-600">Pump / machine</label>
                  <select
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={tillDraft.machineId}
                    onChange={(e) => setTillDraft((d) => ({ ...d, machineId: e.target.value }))}
                  >
                    <option value="">—</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name || `Machine ${m.machine_number}`}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div>
                <label className="text-xs text-slate-600">Opening balance (KES)</label>
                <Input
                  value={tillDraft.openingBalance}
                  onChange={(e) => setTillDraft((d) => ({ ...d, openingBalance: e.target.value }))}
                  inputMode="decimal"
                />
              </div>
            </div>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-1"
                checked={tillDraft.autoSettles}
                onChange={(e) => setTillDraft((d) => ({ ...d, autoSettles: e.target.checked }))}
              />
              <span>
                Safaricom sends this till&apos;s collections to the bank automatically — we should{" "}
                <strong>not</strong> record manual till → bank transfers unless you override.
              </span>
            </label>
            {tillDraft.autoSettles && savedBanks.length > 0 ? (
              <div>
                <label className="text-xs text-slate-600">Settles to bank</label>
                <select
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={tillDraft.autoSettleBankClientKey}
                  onChange={(e) => setTillDraft((d) => ({ ...d, autoSettleBankClientKey: e.target.value }))}
                >
                  <option value="">Choose bank</option>
                  {savedBanks.map((b) => (
                    <option key={b.clientKey} value={b.clientKey}>
                      {b.label.trim() || b.bankName}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={addTillToList}>
              Add till
            </Button>
          </div>
          <p className="text-xs text-slate-500">One till per Buy Goods number (e.g. one per machine).</p>
        </div>

        <div className="flex gap-2">
          {mode === "manage" ? (
            <Button type="button" variant="outline" onClick={() => setEditingLocations(false)}>
              Cancel
            </Button>
          ) : null}
          <Button type="button" className="flex-1 bg-brand text-white" disabled={busy} onClick={saveSetup}>
            Save money locations
          </Button>
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={() => setEditingLocations(true)}>
          Update tills & banks
        </Button>
      </div>
      <div className={pumpCard + " p-4"}>
        <h3 className="text-sm font-semibold text-slate-800">Balances</h3>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {locations.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <span className="font-medium text-slate-900">{l.label}</span>
                <span className="ml-2 text-xs uppercase text-slate-500">{l.kind.replace("_", " ")}</span>
                {l.till_number ? <span className="ml-2 text-xs text-slate-500">Till {l.till_number}</span> : null}
                {l.auto_settles_to_bank ? (
                  <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-800">Auto-settles to bank</span>
                ) : null}
              </div>
              <span className="font-mono text-slate-800">{formatKes(l.balance_kes)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className={pumpCard + " space-y-3 p-4"}>
        <h3 className="text-sm font-semibold text-slate-800">Move money</h3>
        <p className="text-xs text-slate-500">E.g. bank cash collected yesterday, or clear an M-Pesa till to the bank.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <LocationSelect
            label="From"
            value={fromId}
            onChange={setFromId}
            options={activeLocations.map((l) => ({ value: l.id, label: `${l.label} (${formatKes(l.balance_kes)})` }))}
          />
          <LocationSelect
            label="To"
            value={toId}
            onChange={setToId}
            options={activeLocations.filter((l) => l.id !== fromId).map((l) => ({ value: l.id, label: l.label }))}
          />
          <div className="sm:col-span-2">
            <label className="text-xs text-slate-600">Amount (KES)</label>
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs text-slate-600">Note (optional)</label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Banked morning cash" />
          </div>
        </div>
        {showAutoSettleOverride ? (
          <label className="flex items-start gap-2 text-sm text-amber-900">
            <input
              type="checkbox"
              className="mt-1"
              checked={overrideAutoSettle}
              onChange={(e) => setOverrideAutoSettle(e.target.checked)}
            />
            I moved funds manually even though this till is marked auto-settling via Safaricom
          </label>
        ) : null}
        <Button type="button" className="bg-brand text-white" disabled={busy} onClick={recordTransfer}>
          Record transfer
        </Button>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

function LocationSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <label className="text-xs text-slate-600">{label}</label>
      <select
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">—</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}