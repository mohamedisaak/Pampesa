import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { litresSchema, moneySchema } from "@pampesa/validation";
import { FormModal } from "@/components/manager/form-modal";
import { ManagerScreen, OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { ManagerInlineButton, ManagerQuickActions, OpsEmptyState, OpsSectionTitle } from "@/components/manager/manager-ui";
import { SearchablePicker, type PickerOption } from "@/components/searchable-picker";
import { Chip, Field, PrimaryButton } from "@/components/ui/mobile-ui";
import { useManager } from "@/context/manager-context";
import { formatKes } from "@/lib/format-money";
import { createClient } from "@/lib/supabase";

const PAYMENT_METHODS = [
  { value: "cash" as const, label: "Cash" },
  { value: "m_pesa" as const, label: "M-Pesa" },
  { value: "other" as const, label: "Other" },
];

export default function ManagerCustomersScreen() {
  const { ops, bootstrap, busy, runAction } = useManager();
  const customers = ops?.customers ?? [];
  const orgId = bootstrap?.orgId;
  const stationId = ops?.station.id;

  const [addOpen, setAddOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [saleOpen, setSaleOpen] = useState(false);

  const [name, setName] = useState("");
  const [customerNumber, setCustomerNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [vehiclePlates, setVehiclePlates] = useState("");

  const [payCustomerId, setPayCustomerId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<(typeof PAYMENT_METHODS)[number]["value"]>("cash");
  const [payNote, setPayNote] = useState("");

  const [openShiftId, setOpenShiftId] = useState(ops?.openShifts[0]?.id ?? "");
  const [saleCustomerId, setSaleCustomerId] = useState("");
  const [saleFuelId, setSaleFuelId] = useState(ops?.fuelProducts[0]?.id ?? "");
  const [saleMode, setSaleMode] = useState<"litres" | "amount">("litres");
  const [saleLitres, setSaleLitres] = useState("");
  const [saleAmount, setSaleAmount] = useState("");

  const approvedCustomers = customers.filter((c) => c.credit_status === "approved");
  const pendingCustomers = customers.filter((c) => c.credit_status !== "approved");

  const approvedCustomerOptions: PickerOption[] = useMemo(
    () =>
      approvedCustomers.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: `${c.customer_number} · ${formatKes(c.balance)}`,
        searchText: `${c.customer_number} ${c.name}`,
      })),
    [approvedCustomers]
  );

  const allCustomerOptions: PickerOption[] = useMemo(
    () =>
      customers.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: `${c.customer_number} · ${formatKes(c.balance)}`,
        searchText: `${c.customer_number} ${c.name}`,
      })),
    [customers]
  );

  const shiftOptions: PickerOption[] = (ops?.openShifts ?? []).map((s) => ({
    id: s.id,
    title: s.shift_number,
    subtitle: s.employee_label,
  }));

  const fuels = ops?.fuelProducts ?? [];

  return (
    <ManagerScreen title="Customers" subtitle="Credit accounts, payments, and sales">
      <ManagerQuickActions
        actions={[
          {
            key: "add",
            label: "Add customer",
            icon: "person-add-outline",
            primary: true,
            onPress: () => setAddOpen(true),
          },
          {
            key: "pay",
            label: "Receive payment",
            icon: "wallet-outline",
            disabled: !customers.length,
            onPress: () => setPayOpen(true),
          },
          {
            key: "sale",
            label: "Credit sale",
            icon: "card-outline",
            disabled: !approvedCustomers.length || !shiftOptions.length,
            onPress: () => setSaleOpen(true),
          },
        ]}
      />

      {pendingCustomers.length > 0 ? (
        <OpsCard>
          <OpsSectionTitle>Pending approval</OpsSectionTitle>
          {pendingCustomers.map((c) => (
            <View
              key={c.id}
              className="flex-row items-center justify-between border-b border-slate-100 py-3 last:border-b-0"
            >
              <View className="mr-2 min-w-0 flex-1">
                <Text className="text-sm font-semibold text-slate-900">{c.name}</Text>
                <Text className="text-xs text-slate-500">
                  {c.customer_number} · {c.credit_status}
                </Text>
              </View>
              <ManagerInlineButton
                label="Approve"
                disabled={busy || !orgId}
                onPress={() =>
                  void runAction(async () => {
                    if (!orgId) return;
                    const supabase = createClient();
                    const { error } = await supabase.rpc("set_customer_credit_status", {
                      p_organisation_id: orgId,
                      p_customer_id: c.id,
                      p_status: "approved",
                    });
                    if (error) throw new Error(error.message);
                  })
                }
              />
            </View>
          ))}
        </OpsCard>
      ) : null}

      <OpsCard>
        <OpsSectionTitle>All customers</OpsSectionTitle>
        {customers.length === 0 ? (
          <OpsEmptyState
            icon="people-outline"
            title="No customers yet"
            hint="Register credit customers and approve them before selling on credit."
          />
        ) : (
          customers.map((c) => (
            <OpsRow
              key={c.id}
              label={c.name}
              value={formatKes(c.balance)}
              hint={`${c.customer_number} · ${c.credit_status}`}
            />
          ))
        )}
      </OpsCard>

      <FormModal visible={addOpen} title="Add customer" onClose={() => setAddOpen(false)}>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Customer code" value={customerNumber} onChangeText={setCustomerNumber} placeholder="Optional" />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Field label="Credit limit (KES)" value={creditLimit} onChangeText={setCreditLimit} keyboardType="decimal-pad" />
        <Field
          label="Number plates"
          value={vehiclePlates}
          onChangeText={setVehiclePlates}
          placeholder="One per line, e.g. KDG 123A"
          multiline
        />
        <PrimaryButton
          className="mt-4"
          label="Save"
          loading={busy}
          disabled={!orgId}
          onPress={() =>
            void runAction(async () => {
              if (!orgId || !name.trim()) throw new Error("Enter customer name");
              const supabase = createClient();
              const plates = vehiclePlates
                .split(/[\n,;]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              const { error } = await supabase.rpc("create_customer", {
                p_organisation_id: orgId,
                p_name: name.trim(),
                p_customer_number: customerNumber.trim() || undefined,
                p_phone: phone.trim() || undefined,
                p_station_id: stationId,
                p_credit_limit: creditLimit.trim() ? Number(creditLimit) : undefined,
                p_vehicle_registrations: plates.length > 0 ? plates : undefined,
              });
              if (error) throw new Error(error.message);
              setName("");
              setCustomerNumber("");
              setPhone("");
              setCreditLimit("");
              setVehiclePlates("");
              setAddOpen(false);
            })
          }
        />
      </FormModal>

      <FormModal visible={payOpen} title="Receive payment" onClose={() => setPayOpen(false)}>
        <SearchablePicker
          label="Customer"
          placeholder="Search customer"
          options={allCustomerOptions}
          value={payCustomerId}
          onChange={setPayCustomerId}
        />
        <Field label="Amount (KES)" value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" />
        <Text className="mb-2 text-xs font-medium uppercase text-slate-500">Method</Text>
        <View className="mb-3 flex-row flex-wrap gap-2">
          {PAYMENT_METHODS.map((m) => (
            <Chip
              key={m.value}
              label={m.label}
              selected={payMethod === m.value}
              onPress={() => setPayMethod(m.value)}
            />
          ))}
        </View>
        <Field label="Note" value={payNote} onChangeText={setPayNote} placeholder="Optional" />
        <PrimaryButton
          className="mt-4"
          label="Record payment"
          loading={busy}
          disabled={!orgId}
          onPress={() =>
            void runAction(async () => {
              if (!orgId || !payCustomerId) throw new Error("Select customer");
              const parsed = moneySchema.safeParse(payAmount.trim());
              if (!parsed.success) throw new Error("Enter amount");
              const supabase = createClient();
              const { error } = await supabase.rpc("record_customer_payment", {
                p_organisation_id: orgId,
                p_customer_id: payCustomerId,
                p_amount: Number(parsed.data),
                p_payment_method: payMethod,
                p_note: payNote.trim() || undefined,
              });
              if (error) throw new Error(error.message);
              setPayAmount("");
              setPayNote("");
              setPayOpen(false);
            })
          }
        />
      </FormModal>

      <FormModal visible={saleOpen} title="Credit sale" onClose={() => setSaleOpen(false)}>
        {shiftOptions.length === 0 ? (
          <Text className="text-sm text-slate-600">No open shift at this station — attendant must open a shift first.</Text>
        ) : (
          <>
            <SearchablePicker label="Open shift" options={shiftOptions} value={openShiftId} onChange={setOpenShiftId} />
            <SearchablePicker
              label="Customer"
              options={approvedCustomerOptions}
              value={saleCustomerId}
              onChange={setSaleCustomerId}
            />
            <Text className="mb-2 text-xs font-medium uppercase text-slate-500">Fuel</Text>
            <View className="mb-3 flex-row flex-wrap gap-2">
              {fuels.map((p) => (
                <Chip
                  key={p.id}
                  label={p.sellingPrice != null ? `${p.label} · ${p.sellingPrice} KES/L` : p.label}
                  selected={saleFuelId === p.id}
                  onPress={() => setSaleFuelId(p.id)}
                />
              ))}
            </View>
            <View className="mb-3 flex-row gap-2">
              <Chip label="Litres" selected={saleMode === "litres"} onPress={() => setSaleMode("litres")} />
              <Chip label="Amount" selected={saleMode === "amount"} onPress={() => setSaleMode("amount")} />
            </View>
            {saleMode === "litres" ? (
              <Field label="Litres" value={saleLitres} onChangeText={setSaleLitres} keyboardType="decimal-pad" />
            ) : (
              <Field label="Amount (KES)" value={saleAmount} onChangeText={setSaleAmount} keyboardType="decimal-pad" />
            )}
            <PrimaryButton
              className="mt-4"
              label="Record credit sale"
              loading={busy}
              disabled={!orgId}
              onPress={() =>
                void runAction(async () => {
                  if (!orgId || !openShiftId || !saleCustomerId || !saleFuelId) {
                    throw new Error("Complete all fields");
                  }
                  const supabase = createClient();
                  if (saleMode === "litres") {
                    const litres = litresSchema.safeParse(saleLitres.trim());
                    if (!litres.success) throw new Error("Enter litres");
                    const { error } = await supabase.rpc("record_customer_credit_sale", {
                      p_organisation_id: orgId,
                      p_shift_id: openShiftId,
                      p_customer_id: saleCustomerId,
                      p_fuel_product_id: saleFuelId,
                      p_litres: Number(litres.data),
                    });
                    if (error) throw new Error(error.message);
                    setSaleLitres("");
                  } else {
                    const amount = moneySchema.safeParse(saleAmount.trim());
                    if (!amount.success) throw new Error("Enter amount");
                    const { error } = await supabase.rpc("record_customer_credit_sale", {
                      p_organisation_id: orgId,
                      p_shift_id: openShiftId,
                      p_customer_id: saleCustomerId,
                      p_fuel_product_id: saleFuelId,
                      p_sale_amount: Number(amount.data),
                    });
                    if (error) throw new Error(error.message);
                    setSaleAmount("");
                  }
                  setSaleOpen(false);
                })
              }
            />
          </>
        )}
      </FormModal>
    </ManagerScreen>
  );
}