import { Alert, Pressable, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { litresSchema, moneySchema } from "@pampesa/validation";
import { useAttendant } from "@/context/attendant-context";
import { SearchablePicker, type PickerOption } from "@/components/searchable-picker";
import {
  AppHeader,
  AppScreen,
  Banner,
  Card,
  Chip,
  Field,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "@/components/ui/mobile-ui";
import { FormModal } from "@/components/manager/form-modal";
import { createClient } from "@/lib/supabase";
import type { AttendantWorkspace } from "@/lib/workspace";

const PAYMENT_METHODS = [
  { value: "cash" as const, label: "Cash" },
  { value: "m_pesa" as const, label: "M-Pesa" },
  { value: "other" as const, label: "Other" },
];

type SaleEntryMode = "litres" | "amount";

function fuelPriceFor(fuels: NonNullable<AttendantWorkspace["fuel_products"]>, fuelId: string) {
  const row = fuels.find((f) => f.id === fuelId);
  if (row?.selling_price == null || row.selling_price === "") return null;
  const n = Number(row.selling_price);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export default function CreditScreen() {
  const { orgId, shift, busy, error, run, workspace, refresh } = useAttendant();
  const customers = workspace?.credit_customers ?? [];
  const fuels = workspace?.fuel_products ?? [];

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const customerOptions: PickerOption[] = useMemo(
    () =>
      customers.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: c.customer_number,
        searchText: `${c.customer_number} ${c.name}`,
      })),
    [customers]
  );

  const [creditCustomerId, setCreditCustomerId] = useState("");
  const [creditVehicleReg, setCreditVehicleReg] = useState("");
  const [creditFuelId, setCreditFuelId] = useState(fuels[0]?.id ?? "");
  const [saleMode, setSaleMode] = useState<SaleEntryMode>("litres");
  const [creditLitres, setCreditLitres] = useState("");
  const [creditAmount, setCreditAmount] = useState("");

  const [paymentCustomerId, setPaymentCustomerId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHODS)[number]["value"]>("cash");

  const [editOpen, setEditOpen] = useState(false);
  const [editSaleId, setEditSaleId] = useState("");
  const [editCustomerId, setEditCustomerId] = useState("");
  const [editVehicleReg, setEditVehicleReg] = useState("");
  const [editFuelId, setEditFuelId] = useState(fuels[0]?.id ?? "");
  const [editSaleMode, setEditSaleMode] = useState<SaleEntryMode>("litres");
  const [editLitres, setEditLitres] = useState("");
  const [editAmount, setEditAmount] = useState("");

  const closeEdit = () => {
    setEditOpen(false);
    setEditSaleId("");
    setEditCustomerId("");
    setEditVehicleReg("");
    setEditFuelId(fuels[0]?.id ?? "");
    setEditSaleMode("litres");
    setEditLitres("");
    setEditAmount("");
  };

  const resolveCustomerId = (sale: NonNullable<AttendantWorkspace["credit_sales"]>[number]) => {
    if (sale.customer_id) return sale.customer_id;
    const label = (sale.customer_label ?? "").trim().toLowerCase();
    if (!label) return "";
    const match = customers.find((c) => c.name.trim().toLowerCase() === label);
    return match?.id ?? "";
  };

  const openEdit = (sale: NonNullable<AttendantWorkspace["credit_sales"]>[number]) => {
    setEditSaleId(sale.id);
    setEditCustomerId(resolveCustomerId(sale));
    setEditVehicleReg(sale.vehicle_registration ?? "");
    setEditFuelId(sale.fuel_product_id ?? fuels[0]?.id ?? "");
    setEditLitres(String(sale.litres ?? ""));
    setEditAmount(String(sale.amount ?? ""));
    setEditSaleMode("litres");
    setEditOpen(true);
  };

  const setEditMode = (mode: SaleEntryMode) => {
    if (mode === editSaleMode) return;
    const price = fuelPriceFor(fuels, editFuelId);
    if (price) {
      if (mode === "amount" && editLitres.trim()) {
        const litres = Number(editLitres);
        if (Number.isFinite(litres) && litres > 0) {
          setEditAmount((litres * price).toFixed(2));
        }
      } else if (mode === "litres" && editAmount.trim()) {
        const amount = Number(editAmount);
        if (Number.isFinite(amount) && amount > 0) {
          setEditLitres((amount / price).toFixed(3));
        }
      }
    }
    setEditSaleMode(mode);
  };

  const selectedCreditCustomer = customers.find((c) => c.id === creditCustomerId);
  const creditVehicleOptions: PickerOption[] = useMemo(
    () =>
      (selectedCreditCustomer?.vehicles ?? []).map((plate) => ({
        id: plate,
        title: plate,
        subtitle: selectedCreditCustomer?.name,
        searchText: plate,
      })),
    [selectedCreditCustomer]
  );

  const selectedEditCustomer = customers.find((c) => c.id === editCustomerId);
  const editVehicleOptions: PickerOption[] = useMemo(
    () =>
      (selectedEditCustomer?.vehicles ?? []).map((plate) => ({
        id: plate,
        title: plate,
        subtitle: selectedEditCustomer?.name,
        searchText: plate,
      })),
    [selectedEditCustomer]
  );

  const vehicleArg = (customerId: string, reg: string) => {
    const cust = customers.find((c) => c.id === customerId);
    const plates = cust?.vehicles ?? [];
    if (plates.length === 0) return undefined;
    if (!reg.trim()) throw new Error("Select a number plate");
    return reg.trim();
  };

  const saveNewCreditSale = async () => {
    if (!creditCustomerId || !creditFuelId) {
      throw new Error("Select customer and fuel");
    }
    const p_vehicle_registration = vehicleArg(creditCustomerId, creditVehicleReg);
    const supabase = createClient();
    if (saleMode === "litres") {
      const litres = litresSchema.safeParse(creditLitres.trim());
      if (!litres.success) throw new Error("Enter litres");
      const { error: rpcError } = await supabase.rpc("record_customer_credit_sale", {
        p_organisation_id: orgId!,
        p_shift_id: shift!.id,
        p_customer_id: creditCustomerId,
        p_fuel_product_id: creditFuelId,
        p_litres: Number(litres.data),
        p_vehicle_registration,
      });
      if (rpcError) throw new Error(rpcError.message);
      setCreditLitres("");
      setCreditVehicleReg("");
    } else {
      const amount = moneySchema.safeParse(creditAmount.trim());
      if (!amount.success) throw new Error("Enter sale amount");
      const { error: rpcError } = await supabase.rpc("record_customer_credit_sale", {
        p_organisation_id: orgId!,
        p_shift_id: shift!.id,
        p_customer_id: creditCustomerId,
        p_fuel_product_id: creditFuelId,
        p_sale_amount: Number(amount.data),
        p_vehicle_registration,
      });
      if (rpcError) throw new Error(rpcError.message);
      setCreditAmount("");
      setCreditVehicleReg("");
    }
    Alert.alert("Recorded", "Credit sale recorded.");
  };

  const saveEditCreditSale = async () => {
    if (!editSaleId) throw new Error("Missing sale");
    if (!editCustomerId || !editFuelId) {
      throw new Error("Select customer and fuel");
    }
    const p_vehicle_registration = vehicleArg(editCustomerId, editVehicleReg);
    const supabase = createClient();
    if (editSaleMode === "litres") {
      const litres = litresSchema.safeParse(editLitres.trim());
      if (!litres.success) throw new Error("Enter litres");
      const { error: rpcError } = await supabase.rpc("update_customer_credit_sale", {
        p_organisation_id: orgId!,
        p_shift_credit_sale_id: editSaleId,
        p_customer_id: editCustomerId,
        p_fuel_product_id: editFuelId,
        p_litres: Number(litres.data),
        p_vehicle_registration,
      });
      if (rpcError) throw new Error(rpcError.message);
    } else {
      const amount = moneySchema.safeParse(editAmount.trim());
      if (!amount.success) throw new Error("Enter sale amount");
      const { error: rpcError } = await supabase.rpc("update_customer_credit_sale", {
        p_organisation_id: orgId!,
        p_shift_credit_sale_id: editSaleId,
        p_customer_id: editCustomerId,
        p_fuel_product_id: editFuelId,
        p_sale_amount: Number(amount.data),
        p_vehicle_registration,
      });
      if (rpcError) throw new Error(rpcError.message);
    }
    closeEdit();
  };

  const newFuelPrice = fuelPriceFor(fuels, creditFuelId);
  const editFuelPrice = fuelPriceFor(fuels, editFuelId);

  const estimatedLitresNew = useMemo(() => {
    if (saleMode !== "amount" || !newFuelPrice) return null;
    const amount = moneySchema.safeParse(creditAmount.trim());
    if (!amount.success) return null;
    return (Number(amount.data) / newFuelPrice).toFixed(3);
  }, [saleMode, newFuelPrice, creditAmount]);

  const estimatedAmountNew = useMemo(() => {
    if (saleMode !== "litres" || !newFuelPrice) return null;
    const litres = litresSchema.safeParse(creditLitres.trim());
    if (!litres.success) return null;
    return (Number(litres.data) * newFuelPrice).toFixed(2);
  }, [saleMode, newFuelPrice, creditLitres]);

  const estimatedLitresEdit = useMemo(() => {
    if (editSaleMode !== "amount" || !editFuelPrice) return null;
    const amount = moneySchema.safeParse(editAmount.trim());
    if (!amount.success) return null;
    return (Number(amount.data) / editFuelPrice).toFixed(3);
  }, [editSaleMode, editFuelPrice, editAmount]);

  const estimatedAmountEdit = useMemo(() => {
    if (editSaleMode !== "litres" || !editFuelPrice) return null;
    const litres = litresSchema.safeParse(editLitres.trim());
    if (!litres.success) return null;
    return (Number(litres.data) * editFuelPrice).toFixed(2);
  }, [editSaleMode, editFuelPrice, editLitres]);

  if (!shift || !orgId) {
    return (
      <AppScreen>
        <AppHeader />
        <Banner message="Open a shift from Home first." />
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      <AppHeader />
      {error ? <Banner message={error} tone="error" /> : null}

      <Card>
        <SectionTitle title="Credit sale" subtitle="Approved customers only — fuel dispensed on credit this shift." />
        {customers.length === 0 ? (
          <Text className="text-sm text-slate-500">
            No approved credit customers for this station. New customers must be{" "}
            <Text className="font-semibold">approved</Text> on station-web (Credit customers → Approve) before they
            appear here. This list refreshes when you open the Credit tab.
          </Text>
        ) : (
          <>
            <SearchablePicker
              label="Customer"
              placeholder="Search or select customer"
              options={customerOptions}
              value={creditCustomerId}
              onChange={(id) => {
                setCreditCustomerId(id);
                setCreditVehicleReg("");
              }}
            />
            {creditVehicleOptions.length > 0 ? (
              <SearchablePicker
                label="Number plate"
                placeholder="Select vehicle plate"
                options={creditVehicleOptions}
                value={creditVehicleReg}
                onChange={setCreditVehicleReg}
              />
            ) : creditCustomerId ? (
              <Text className="mb-3 text-xs text-amber-700">
                This customer has no plates on file — ask the manager to add them in station Customers.
              </Text>
            ) : null}
            <Text className="mb-2 text-xs font-medium uppercase text-slate-500">Fuel</Text>
            <View className="mb-3 flex-row flex-wrap gap-2">
              {fuels.map((p) => (
                <Chip
                  key={p.id}
                  label={
                    p.selling_price != null && p.selling_price !== ""
                      ? `${p.label} · ${p.selling_price} KES/L`
                      : p.label
                  }
                  selected={creditFuelId === p.id}
                  onPress={() => setCreditFuelId(p.id)}
                />
              ))}
            </View>
            <Text className="mb-2 text-xs font-medium uppercase text-slate-500">Record by</Text>
            <View className="mb-3 flex-row flex-wrap gap-2">
              <Chip label="Litres" selected={saleMode === "litres"} onPress={() => setSaleMode("litres")} />
              <Chip label="Amount (KES)" selected={saleMode === "amount"} onPress={() => setSaleMode("amount")} />
            </View>
            {saleMode === "litres" ? (
              <>
                <Field label="Litres" keyboardType="decimal-pad" value={creditLitres} onChangeText={setCreditLitres} />
                {estimatedAmountNew != null ? (
                  <Text className="mb-3 text-xs text-slate-500">≈ {estimatedAmountNew} KES at current price</Text>
                ) : null}
              </>
            ) : (
              <>
                <Field
                  label="Sale amount (KES)"
                  keyboardType="decimal-pad"
                  value={creditAmount}
                  onChangeText={setCreditAmount}
                  placeholder="e.g. fuel worth 5000"
                />
                {estimatedLitresNew != null ? (
                  <Text className="mb-3 text-xs text-slate-500">≈ {estimatedLitresNew} L at current price</Text>
                ) : newFuelPrice == null ? (
                  <Text className="mb-3 text-xs text-amber-700">Selling price not set for this fuel.</Text>
                ) : null}
              </>
            )}
            <PrimaryButton
              label="Record credit sale"
              loading={busy}
              onPress={() => void run(async () => saveNewCreditSale())}
            />
          </>
        )}
        <View className="mt-4 gap-2">
          <Text className="text-xs font-semibold uppercase tracking-wide text-slate-500">This shift</Text>
          {(workspace?.credit_sales ?? []).length === 0 ? (
            <Text className="text-sm text-slate-500">No credit sales yet.</Text>
          ) : null}
          {(workspace?.credit_sales ?? []).map((c) => (
            <Pressable
              key={c.id}
              onPress={() => openEdit(c)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 active:bg-slate-100"
            >
              <View className="flex-row items-center justify-between gap-2">
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-medium text-slate-800">{c.customer_label}</Text>
                  <Text className="text-xs text-slate-500">
                    {c.amount} KES · {c.litres} L
                    {c.vehicle_registration ? ` · ${c.vehicle_registration}` : ""}
                  </Text>
                </View>
                <Text className="text-xs font-semibold text-brand">Edit</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Card>

      <FormModal visible={editOpen} title="Edit credit sale" onClose={closeEdit}>
        <SearchablePicker
          label="Customer"
          placeholder="Search or select customer"
          options={customerOptions}
          value={editCustomerId}
          onChange={(id) => {
            setEditCustomerId(id);
            setEditVehicleReg("");
          }}
        />
        {editVehicleOptions.length > 0 ? (
          <SearchablePicker
            label="Number plate"
            placeholder="Select vehicle plate"
            options={editVehicleOptions}
            value={editVehicleReg}
            onChange={setEditVehicleReg}
          />
        ) : null}
        <Text className="mb-2 text-xs font-medium uppercase text-slate-500">Fuel</Text>
        <View className="mb-3 flex-row flex-wrap gap-2">
          {fuels.map((p) => (
            <Chip
              key={p.id}
              label={
                p.selling_price != null && p.selling_price !== ""
                  ? `${p.label} · ${p.selling_price} KES/L`
                  : p.label
              }
              selected={editFuelId === p.id}
              onPress={() => setEditFuelId(p.id)}
            />
          ))}
        </View>
        <Text className="mb-2 text-xs font-medium uppercase text-slate-500">Record by</Text>
        <View className="mb-3 flex-row flex-wrap gap-2">
          <Chip label="Litres" selected={editSaleMode === "litres"} onPress={() => setEditMode("litres")} />
          <Chip label="Amount (KES)" selected={editSaleMode === "amount"} onPress={() => setEditMode("amount")} />
        </View>
        {editSaleMode === "litres" ? (
          <>
            <Field label="Litres" keyboardType="decimal-pad" value={editLitres} onChangeText={setEditLitres} />
            {estimatedAmountEdit != null ? (
              <Text className="mb-3 text-xs text-slate-500">≈ {estimatedAmountEdit} KES at current price</Text>
            ) : null}
          </>
        ) : (
          <>
            <Field
              label="Sale amount (KES)"
              keyboardType="decimal-pad"
              value={editAmount}
              onChangeText={setEditAmount}
              placeholder="e.g. fuel worth 5000"
            />
            {estimatedLitresEdit != null ? (
              <Text className="mb-3 text-xs text-slate-500">≈ {estimatedLitresEdit} L at current price</Text>
            ) : editFuelPrice == null ? (
              <Text className="mb-3 text-xs text-amber-700">Selling price not set for this fuel.</Text>
            ) : null}
          </>
        )}
        <PrimaryButton
          label="Save changes"
          loading={busy}
          onPress={() => {
            if (!editSaleId) return;
            void run(async () => {
              await saveEditCreditSale();
            });
          }}
        />
      </FormModal>

      <Card>
        <SectionTitle
          title="Customer payment"
          subtitle="Settles prior credit on the customer account. Cash or M-Pesa adjusts this shift’s till reconciliation."
        />
        <SearchablePicker
          label="Customer"
          placeholder="Search or select customer"
          options={customerOptions}
          value={paymentCustomerId}
          onChange={setPaymentCustomerId}
        />
        <Text className="mb-2 text-xs font-medium uppercase text-slate-500">Payment method</Text>
        <View className="mb-3 flex-row flex-wrap gap-2">
          {PAYMENT_METHODS.map((m) => (
            <Chip
              key={m.value}
              label={m.label}
              selected={paymentMethod === m.value}
              onPress={() => setPaymentMethod(m.value)}
            />
          ))}
        </View>
        <Field label="Amount (KES)" keyboardType="decimal-pad" value={paymentAmount} onChangeText={setPaymentAmount} />
        <SecondaryButton
          label="Record payment"
          disabled={busy || !paymentCustomerId || !shift?.id}
          onPress={() =>
            void run(async () => {
              if (!shift?.id) throw new Error("Open a shift before recording a payment.");
              const amount = moneySchema.safeParse(paymentAmount.trim());
              if (!amount.success) throw new Error("Enter payment amount");
              const supabase = createClient();
              const { error: rpcError } = await supabase.rpc("record_customer_payment", {
                p_organisation_id: orgId,
                p_customer_id: paymentCustomerId,
                p_amount: Number(amount.data),
                p_payment_method: paymentMethod,
                p_shift_id: shift.id,
              });
              if (rpcError) throw new Error(rpcError.message);
              setPaymentAmount("");
              await refresh();
              Alert.alert("Recorded", "Customer balance updated.");
            })
          }
        />
      </Card>
    </AppScreen>
  );
}