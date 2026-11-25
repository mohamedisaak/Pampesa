import { useState } from "react";
import { View } from "react-native";
import { moneySchema } from "@pampesa/validation";
import { FormModal } from "@/components/manager/form-modal";
import { ManagerScreen, OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { ManagerQuickActions, OpsEmptyState, OpsSectionTitle } from "@/components/manager/manager-ui";
import { SearchablePicker, type PickerOption } from "@/components/searchable-picker";
import { Field, PrimaryButton } from "@/components/ui/mobile-ui";
import { useManager } from "@/context/manager-context";
import { formatKes, formatLitres, nairobiToday } from "@/lib/format-money";
import { createClient } from "@/lib/supabase";

export default function ManagerSpendingScreen() {
  const { ops, bootstrap, busy, runAction } = useManager();
  const expenses = ops?.expenses ?? [];
  const purchases = ops?.purchases ?? [];

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(nairobiToday());
  const [categoryId, setCategoryId] = useState(ops?.expenseCategories[0]?.id ?? "");
  const [supplierId, setSupplierId] = useState("");

  const [tankId, setTankId] = useState(ops?.tanks[0]?.id ?? "");
  const [litres, setLitres] = useState("");
  const [deliveryRef, setDeliveryRef] = useState("");
  const [deliverySupplierId, setDeliverySupplierId] = useState("");

  const categoryOptions: PickerOption[] = (ops?.expenseCategories ?? []).map((c) => ({
    id: c.id,
    title: c.name,
  }));
  const supplierOptions: PickerOption[] = [
    { id: "", title: "No supplier" },
    ...(ops?.suppliers ?? []).map((s) => ({ id: s.id, title: s.name })),
  ];
  const fuelSupplierOptions: PickerOption[] = (ops?.suppliers ?? [])
    .filter((s) => s.is_fuel_supplier)
    .map((s) => ({ id: s.id, title: s.name }));
  const tankOptions: PickerOption[] = (ops?.tanks ?? []).map((t) => ({
    id: t.id,
    title: t.label,
    subtitle: formatLitres(t.stockLitres),
  }));

  const orgId = bootstrap?.orgId;
  const stationId = ops?.station.id;

  return (
    <ManagerScreen title="Expenses & purchases" subtitle="Record spending and fuel deliveries">
      <ManagerQuickActions
        actions={[
          {
            key: "expense",
            label: "Add expense",
            icon: "receipt-outline",
            primary: true,
            disabled: !orgId,
            onPress: () => setExpenseOpen(true),
          },
          {
            key: "delivery",
            label: "Add delivery",
            icon: "water-outline",
            disabled: !tankOptions.length,
            onPress: () => setDeliveryOpen(true),
          },
        ]}
      />

      <OpsCard>
        <OpsSectionTitle>Expenses</OpsSectionTitle>
        {expenses.length === 0 ? (
          <OpsEmptyState icon="receipt-outline" title="No expenses yet" hint="Record station spending as it happens." />
        ) : (
          expenses.map((e) => (
            <OpsRow
              key={e.id}
              label={e.title}
              value={formatKes(e.amount)}
              hint={`${e.expense_date} · ${e.status}`}
            />
          ))
        )}
      </OpsCard>

      <OpsCard>
        <OpsSectionTitle>Purchases (deliveries)</OpsSectionTitle>
        {purchases.length === 0 ? (
          <OpsEmptyState icon="water-outline" title="No deliveries yet" hint="Log fuel when a tanker offloads." />
        ) : (
          purchases.map((p) => (
            <OpsRow
              key={p.id}
              label={p.tankLabel}
              value={formatLitres(p.litres)}
              hint={[p.date, p.reference].filter(Boolean).join(" · ")}
            />
          ))
        )}
      </OpsCard>

      <FormModal visible={expenseOpen} title="Add expense" onClose={() => setExpenseOpen(false)}>
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Electricity" />
        <Field label="Amount (KES)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Field label="Date (YYYY-MM-DD)" value={expenseDate} onChangeText={setExpenseDate} />
        {categoryOptions.length > 0 ? (
          <SearchablePicker
            label="Category"
            options={categoryOptions}
            value={categoryId}
            onChange={setCategoryId}
          />
        ) : null}
        <SearchablePicker
          label="Supplier"
          options={supplierOptions}
          value={supplierId}
          onChange={setSupplierId}
        />
        <PrimaryButton
          className="mt-4"
          label="Save expense"
          loading={busy}
          disabled={!orgId || !stationId}
          onPress={() =>
            void runAction(async () => {
              if (!orgId || !stationId) throw new Error("Missing station");
              const parsed = moneySchema.safeParse(amount.trim());
              if (!parsed.success || !title.trim()) throw new Error("Enter title and amount");
              const supabase = createClient();
              const { error } = await supabase.rpc("record_expense", {
                p_organisation_id: orgId,
                p_title: title.trim(),
                p_amount: Number(parsed.data),
                p_station_id: stationId,
                p_category_id: categoryId || undefined,
                p_supplier_id: supplierId || undefined,
                p_expense_date: expenseDate || undefined,
              });
              if (error) throw new Error(error.message);
              setTitle("");
              setAmount("");
              setExpenseOpen(false);
            })
          }
        />
      </FormModal>

      <FormModal visible={deliveryOpen} title="Fuel delivery" onClose={() => setDeliveryOpen(false)}>
        <SearchablePicker label="Tank" options={tankOptions} value={tankId} onChange={setTankId} />
        <Field label="Litres" value={litres} onChangeText={setLitres} keyboardType="decimal-pad" />
        <Field label="Delivery note / invoice" value={deliveryRef} onChangeText={setDeliveryRef} />
        {fuelSupplierOptions.length > 0 ? (
          <SearchablePicker
            label="Fuel supplier"
            options={[{ id: "", title: "Optional" }, ...fuelSupplierOptions]}
            value={deliverySupplierId}
            onChange={setDeliverySupplierId}
          />
        ) : null}
        <PrimaryButton
          className="mt-4"
          label="Record delivery"
          loading={busy}
          disabled={!orgId || !stationId}
          onPress={() =>
            void runAction(async () => {
              if (!orgId || !stationId || !tankId) throw new Error("Choose a tank");
              const qty = Number(litres.trim());
              if (!Number.isFinite(qty) || qty <= 0) throw new Error("Enter litres");
              const supabase = createClient();
              const { error } = await supabase.rpc("record_fuel_delivery", {
                p_organisation_id: orgId,
                p_station_id: stationId,
                p_tank_id: tankId,
                p_litres: qty,
                p_reference: deliveryRef.trim() || undefined,
                p_supplier_id: deliverySupplierId || undefined,
              });
              if (error) throw new Error(error.message);
              setLitres("");
              setDeliveryRef("");
              setDeliveryOpen(false);
            })
          }
        />
      </FormModal>
    </ManagerScreen>
  );
}