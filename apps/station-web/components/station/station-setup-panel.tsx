"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  emailSchema,
  employeeNameSchema,
  employeeNumberSchema,
  fuelPriceSchema,
  kenyanPhoneSchema,
  litresSchema,
  machineNozzleCountSchema,
} from "@pampesa/validation";
import { isAllowedNozzleCount } from "@pampesa/business-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

type FuelProduct = { id: string; product_code: string; name: string };
type StationFuelProduct = {
  id: string;
  fuel_product_id: string;
  current_selling_price: string;
  current_purchase_price: string | null;
  active: boolean;
};
type Tank = {
  id: string;
  tank_number: string;
  fuel_product_id: string;
  capacity_litres: string;
  opening_stock_litres: string;
  current_stock_litres: string;
};
type Machine = {
  id: string;
  machine_number: string;
  name: string;
  nozzle_count: number;
};
type Nozzle = {
  id: string;
  machine_id: string;
  nozzle_number: number;
  fuel_product_id: string | null;
  current_tank_id: string | null;
};
type Employee = {
  id: string;
  employee_number: string;
  full_name: string;
  status: string;
  email: string | null;
  user_id: string | null;
};

type Props = {
  orgId: string;
  stationId: string;
  fuelProducts: FuelProduct[];
  stationFuelProducts: StationFuelProduct[];
  tanks: Tank[];
  machines: Machine[];
  nozzles: Nozzle[];
  employees: Employee[];
  assignedEmployeeIds: string[];
};

const employeeSchema = z.object({
  employeeNumber: employeeNumberSchema,
  fullName: employeeNameSchema,
  phone: z.union([z.literal(""), kenyanPhoneSchema]).optional(),
  email: z.union([z.literal(""), emailSchema]).optional(),
});

const fuelPriceFormSchema = z.object({
  sellingPrice: fuelPriceSchema,
  purchasePrice: z.union([z.literal(""), fuelPriceSchema]),
});

const tankSchema = z
  .object({
    tankNumber: z.string().trim().min(1, "Tank number is required"),
    fuelProductId: z.string().uuid(),
    capacityLitres: litresSchema,
    openingStockLitres: litresSchema,
  })
  .refine((v) => Number(v.openingStockLitres) <= Number(v.capacityLitres), {
    message: "Dip reading cannot exceed tank capacity",
    path: ["openingStockLitres"],
  });

const machineSchema = z.object({
  machineNumber: z.string().trim().min(1, "Machine number is required"),
  name: z.string().trim().min(2, "Name is required"),
  nozzleCount: machineNozzleCountSchema,
});

export function StationSetupPanel({
  orgId,
  stationId,
  fuelProducts,
  stationFuelProducts,
  tanks,
  machines,
  nozzles,
  employees,
  assignedEmployeeIds,
}: Props) {
  const router = useRouter();
  const [globalError, setGlobalError] = useState<string | null>(null);

  const priceByProductId = useMemo(() => {
    const map = new Map<string, StationFuelProduct>();
    for (const row of stationFuelProducts) {
      map.set(row.fuel_product_id, row);
    }
    return map;
  }, [stationFuelProducts]);

  const linkableFuelProducts = useMemo(
    () =>
      fuelProducts.filter(
        (p) => priceByProductId.has(p.id) && tanks.some((t) => t.fuel_product_id === p.id)
      ),
    [fuelProducts, priceByProductId, tanks]
  );

  const employeeForm = useForm<z.infer<typeof employeeSchema>>({
    resolver: zodResolver(employeeSchema),
    defaultValues: { employeeNumber: "", fullName: "", phone: "", email: "" },
  });

  const tankForm = useForm<z.infer<typeof tankSchema>>({
    resolver: zodResolver(tankSchema),
    defaultValues: {
      tankNumber: "",
      fuelProductId: fuelProducts[0]?.id ?? "",
      capacityLitres: "",
      openingStockLitres: "",
    },
  });

  const machineForm = useForm<z.infer<typeof machineSchema>>({
    resolver: zodResolver(machineSchema),
    defaultValues: { machineNumber: "", name: "", nozzleCount: 2 },
  });

  async function refresh() {
    router.refresh();
  }

  async function saveFuelPrice(productId: string, values: z.infer<typeof fuelPriceFormSchema>) {
    setGlobalError(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("upsert_station_fuel_product", {
      p_organisation_id: orgId,
      p_station_id: stationId,
      p_fuel_product_id: productId,
      p_selling_price: Number(values.sellingPrice),
      p_purchase_price: values.purchasePrice ? Number(values.purchasePrice) : null,
    });
    if (error) {
      setGlobalError(error.message);
      return;
    }
    await refresh();
  }

  return (
    <div className="space-y-6">
      {globalError && <p className="text-sm text-red-600">{globalError}</p>}

      <section id="prices" className="space-y-3">
        <h2 className="text-lg font-semibold">Fuel prices</h2>
        <p className="text-sm text-gray-600">
          Set selling prices before connecting nozzles. Enable each product you sell at this station.
        </p>
        {fuelProducts.map((product) => (
          <FuelPriceRow
            key={product.id}
            product={product}
            existing={priceByProductId.get(product.id)}
            onSave={(values) => saveFuelPrice(product.id, values)}
          />
        ))}
      </section>

      <section id="tanks" className="space-y-3">
        <h2 className="text-lg font-semibold">Tanks</h2>
        <p className="text-sm text-gray-600">
          Record tank capacity and the opening <strong>dip-stick reading</strong> (litres in the tank when
          you start using Pampesa).
        </p>
        {tanks.length > 0 && (
          <ul className="space-y-2 text-sm text-gray-700">
            {tanks.map((t) => (
              <li key={t.id} className="rounded-md border p-3">
                <p className="font-medium">
                  Tank {t.tank_number} — {fuelProducts.find((p) => p.id === t.fuel_product_id)?.name ?? "product"}
                </p>
                <p className="text-xs text-gray-500">
                  Capacity {t.capacity_litres} L · Opening dip {t.opening_stock_litres} L · Current{" "}
                  {t.current_stock_litres} L
                </p>
                <TankOpeningStockEditor
                  orgId={orgId}
                  tankId={t.id}
                  capacityLitres={t.capacity_litres}
                  openingStockLitres={t.opening_stock_litres}
                  onError={setGlobalError}
                  onSaved={refresh}
                />
              </li>
            ))}
          </ul>
        )}
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={tankForm.handleSubmit(async (values) => {
            setGlobalError(null);
            const supabase = createClient();
            const { error } = await supabase.rpc("create_tank", {
              p_organisation_id: orgId,
              p_station_id: stationId,
              p_tank_number: values.tankNumber,
              p_fuel_product_id: values.fuelProductId,
              p_capacity_litres: Number(values.capacityLitres),
              p_opening_stock_litres: Number(values.openingStockLitres),
            });
            if (error) {
              setGlobalError(error.message);
              return;
            }
            tankForm.reset({
              tankNumber: "",
              fuelProductId: values.fuelProductId,
              capacityLitres: "",
              openingStockLitres: "",
            });
            await refresh();
          })}
        >
          <Input placeholder="Tank number" {...tankForm.register("tankNumber")} />
          <select
            className="h-10 rounded-md border border-gray-200 px-3 text-sm"
            {...tankForm.register("fuelProductId")}
          >
            {fuelProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Input placeholder="Capacity (litres)" {...tankForm.register("capacityLitres")} />
          <Input placeholder="Opening dip (litres)" {...tankForm.register("openingStockLitres")} />
          {tankForm.formState.errors.openingStockLitres && (
            <p className="text-sm text-red-600 sm:col-span-2">
              {tankForm.formState.errors.openingStockLitres.message}
            </p>
          )}
          <Button type="submit" className="bg-brand text-white sm:col-span-2" disabled={tankForm.formState.isSubmitting}>
            Add tank
          </Button>
        </form>
      </section>

      <section id="machines" className="space-y-3">
        <h2 className="text-lg font-semibold">Pump machines & nozzles</h2>
        {linkableFuelProducts.length === 0 && (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            To link a nozzle to a tank: <strong>enable</strong> a fuel product under Fuel prices, then{" "}
            <strong>add a tank</strong> for that same product. Link tank stays disabled until both exist.
          </p>
        )}
        {machines.map((machine) => {
          const machineNozzles = nozzles.filter((n) => n.machine_id === machine.id);
          return (
            <div key={machine.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-medium">
                  {machine.name} ({machine.machine_number}) — {machine.nozzle_count} nozzle(s)
                </p>
                <DeleteMachineButton
                  orgId={orgId}
                  stationId={stationId}
                  machine={machine}
                  onError={setGlobalError}
                  onDeleted={refresh}
                />
              </div>
              <ul className="mt-2 space-y-2 text-sm">
                {machineNozzles.map((nozzle) => (
                  <NozzleConfigureRow
                    key={nozzle.id}
                    orgId={orgId}
                    nozzle={nozzle}
                    label={`Nozzle ${nozzle.nozzle_number}`}
                    allFuelProducts={fuelProducts}
                    linkableProducts={linkableFuelProducts}
                    tanks={tanks}
                    onSaved={refresh}
                    onError={setGlobalError}
                  />
                ))}
              </ul>
            </div>
          );
        })}
        <form
          className="grid gap-2 sm:grid-cols-3"
          onSubmit={machineForm.handleSubmit(async (values) => {
            setGlobalError(null);
            if (!isAllowedNozzleCount(values.nozzleCount)) {
              setGlobalError("Nozzle count must be 1, 2, or 4");
              return;
            }
            const supabase = createClient();
            const { error } = await supabase.rpc("create_machine", {
              p_organisation_id: orgId,
              p_station_id: stationId,
              p_machine_number: values.machineNumber,
              p_name: values.name,
              p_nozzle_count: values.nozzleCount,
            });
            if (error) {
              setGlobalError(error.message);
              return;
            }
            machineForm.reset({ machineNumber: "", name: "", nozzleCount: values.nozzleCount });
            await refresh();
          })}
        >
          <Input placeholder="Machine number" {...machineForm.register("machineNumber")} />
          <Input placeholder="Display name" {...machineForm.register("name")} />
          <select
            className="h-10 rounded-md border border-gray-200 px-3 text-sm"
            {...machineForm.register("nozzleCount", { valueAsNumber: true })}
          >
            <option value={1}>1 nozzle</option>
            <option value={2}>2 nozzles</option>
            <option value={4}>4 nozzles</option>
          </select>
          <Button type="submit" className="bg-brand text-white sm:col-span-3" disabled={machineForm.formState.isSubmitting}>
            Add machine
          </Button>
        </form>
      </section>

      <section id="employees" className="space-y-3">
        <h2 className="text-lg font-semibold">Employees</h2>
        <p className="text-xs text-muted-foreground">
          Set each attendant&apos;s mobile login (email and password) here, then share those credentials for the
          Pampesa mobile app.
        </p>
        {employees.length > 0 && (
          <ul className="space-y-4 text-sm text-gray-700">
            {employees.map((e) => (
              <li key={e.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {e.full_name} ({e.employee_number})
                    {e.user_id ? (
                      <span className="ml-2 text-xs text-emerald-600">Mobile login active</span>
                    ) : null}
                  </span>
                  {assignedEmployeeIds.includes(e.id) ? (
                    <span className="text-xs text-gray-500">Assigned here</span>
                  ) : (
                    <Button
                      type="button"
                      size="default"
                      variant="outline"
                      onClick={async () => {
                        const supabase = createClient();
                        const { error } = await supabase.rpc("assign_employee_to_station", {
                          p_organisation_id: orgId,
                          p_station_id: stationId,
                          p_employee_id: e.id,
                          p_is_primary: false,
                        });
                        if (error) setGlobalError(error.message);
                        else await refresh();
                      }}
                    >
                      Assign to station
                    </Button>
                  )}
                </div>
                <EmployeeMobileLoginForm
                  orgId={orgId}
                  employee={e}
                  onError={setGlobalError}
                  onSuccess={refresh}
                />
              </li>
            ))}
          </ul>
        )}
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={employeeForm.handleSubmit(async (values) => {
            setGlobalError(null);
            const supabase = createClient();
            const { data: employeeId, error } = await supabase.rpc("create_employee", {
              p_organisation_id: orgId,
              p_employee_number: values.employeeNumber,
              p_full_name: values.fullName,
              p_phone: values.phone || null,
              p_email: values.email || null,
            });
            if (error) {
              setGlobalError(error.message);
              return;
            }
            if (employeeId) {
              await supabase.rpc("assign_employee_to_station", {
                p_organisation_id: orgId,
                p_station_id: stationId,
                p_employee_id: employeeId,
                p_is_primary: true,
              });
            }
            employeeForm.reset();
            await refresh();
          })}
        >
          <Input placeholder="Employee number" {...employeeForm.register("employeeNumber")} />
          <Input placeholder="Full name" {...employeeForm.register("fullName")} />
          <Input placeholder="Phone (optional)" {...employeeForm.register("phone")} />
          <Input placeholder="Email (optional)" {...employeeForm.register("email")} />
          <Button type="submit" className="bg-brand text-white sm:col-span-2" disabled={employeeForm.formState.isSubmitting}>
            Add employee
          </Button>
        </form>
      </section>
    </div>
  );
}

function EmployeeMobileLoginForm({
  orgId,
  employee,
  onError,
  onSuccess,
}: {
  orgId: string;
  employee: Employee;
  onError: (msg: string | null) => void;
  onSuccess: () => Promise<void>;
}) {
  const [email, setEmail] = useState(employee.email ?? "");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setEmail(employee.email ?? "");
  }, [employee.email]);

  return (
    <form
      className="mt-3 grid gap-2 sm:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        onError(null);
        setSuccess(null);
        setPending(true);
        try {
          const response = await fetch(`/api/org/${orgId}/employees/${employee.id}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: email.trim(),
              password,
              fullName: employee.full_name,
            }),
          });
          const payload = (await response.json()) as { error?: string; message?: string; email?: string };
          if (!response.ok) {
            onError(payload.error ?? "Could not save login");
            return;
          }
          setPassword("");
          setSuccess(
            payload.message ??
              `Login ready for ${payload.email ?? email}. Share the email and password you entered with ${employee.full_name}.`
          );
          await onSuccess();
        } catch {
          onError("Request failed — check your connection");
        } finally {
          setPending(false);
        }
      }}
    >
      <Input
        type="email"
        placeholder="Login email"
        autoComplete="off"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Input
        type="password"
        placeholder={employee.user_id ? "New password (min 8)" : "Password (min 8)"}
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Button
        type="submit"
        className="bg-brand text-white sm:col-span-2"
        disabled={pending || !email.trim() || password.length < 8}
      >
        {employee.user_id ? "Update mobile login" : "Create mobile login"}
      </Button>
      {success ? <p className="text-xs text-emerald-600 sm:col-span-2">{success}</p> : null}
    </form>
  );
}

function TankOpeningStockEditor({
  orgId,
  tankId,
  capacityLitres,
  openingStockLitres,
  onError,
  onSaved,
}: {
  orgId: string;
  tankId: string;
  capacityLitres: string;
  openingStockLitres: string;
  onError: (msg: string | null) => void;
  onSaved: () => Promise<void>;
}) {
  const [value, setValue] = useState(openingStockLitres);
  const [pending, setPending] = useState(false);
  const needsDip = Number(openingStockLitres) === 0;

  useEffect(() => {
    setValue(openingStockLitres);
  }, [openingStockLitres]);

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {needsDip && <span className="text-xs text-amber-700">Set opening dip reading</span>}
      <Input
        className="h-8 w-32"
        placeholder="Dip (L)"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button
        type="button"
        size="default"
        variant="outline"
        className="h-8"
        disabled={pending}
        onClick={async () => {
          onError(null);
          const parsed = litresSchema.safeParse(value.trim());
          if (!parsed.success) {
            onError(parsed.error.issues[0]?.message ?? "Invalid litres");
            return;
          }
          if (Number(parsed.data) > Number(capacityLitres)) {
            onError("Dip reading cannot exceed capacity");
            return;
          }
          setPending(true);
          const supabase = createClient();
          const { error } = await supabase.rpc("set_tank_opening_stock", {
            p_organisation_id: orgId,
            p_tank_id: tankId,
            p_opening_stock_litres: Number(parsed.data),
          });
          setPending(false);
          if (error) onError(error.message);
          else await onSaved();
        }}
      >
        {pending ? "Saving…" : "Save dip"}
      </Button>
    </div>
  );
}

function FuelPriceRow({
  product,
  existing,
  onSave,
}: {
  product: FuelProduct;
  existing?: StationFuelProduct;
  onSave: (values: z.infer<typeof fuelPriceFormSchema>) => Promise<void>;
}) {
  const form = useForm<z.infer<typeof fuelPriceFormSchema>>({
    resolver: zodResolver(fuelPriceFormSchema),
    defaultValues: {
      sellingPrice: existing?.current_selling_price ?? "",
      purchasePrice: existing?.current_purchase_price ?? "",
    },
  });

  return (
    <form
      className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-end"
      onSubmit={form.handleSubmit(onSave)}
    >
      <div className="min-w-[6rem] text-sm font-medium">{product.name}</div>
      <div className="flex flex-1 flex-col gap-1">
        <label className="text-xs text-gray-500">Selling (KES/L)</label>
        <Input {...form.register("sellingPrice")} placeholder="e.g. 178.5000" />
        {form.formState.errors.sellingPrice && (
          <p className="text-xs text-red-600">{form.formState.errors.sellingPrice.message}</p>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1">
        <label className="text-xs text-gray-500">Purchase (optional)</label>
        <Input {...form.register("purchasePrice")} />
      </div>
      <Button type="submit" className="bg-brand text-white" disabled={form.formState.isSubmitting}>
        {existing ? "Update" : "Enable"}
      </Button>
    </form>
  );
}

function DeleteMachineButton({
  orgId,
  stationId,
  machine,
  onError,
  onDeleted,
}: {
  orgId: string;
  stationId: string;
  machine: Machine;
  onError: (msg: string | null) => void;
  onDeleted: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return confirming ? (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-xs text-gray-600">Remove {machine.name}?</span>
      <Button
        type="button"
        size="default"
        variant="outline"
        className="h-8 border-red-200 text-red-700 hover:bg-red-50"
        disabled={pending}
        onClick={async () => {
          onError(null);
          setPending(true);
          const supabase = createClient();
          const { error } = await supabase.rpc("delete_machine", {
            p_organisation_id: orgId,
            p_station_id: stationId,
            p_machine_id: machine.id,
          });
          setPending(false);
          if (error) {
            onError(error.message);
            setConfirming(false);
            return;
          }
          setConfirming(false);
          await onDeleted();
        }}
      >
        {pending ? "Removing…" : "Yes, delete"}
      </Button>
      <Button
        type="button"
        size="default"
        variant="outline"
        className="h-8"
        disabled={pending}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </Button>
    </div>
  ) : (
    <Button
      type="button"
      size="default"
      variant="outline"
      className="h-8 text-red-700 hover:bg-red-50"
      onClick={() => {
        onError(null);
        setConfirming(true);
      }}
    >
      Delete machine
    </Button>
  );
}

function NozzleConfigureRow({
  orgId,
  nozzle,
  label,
  allFuelProducts,
  linkableProducts,
  tanks,
  onSaved,
  onError,
}: {
  orgId: string;
  nozzle: Nozzle;
  label: string;
  allFuelProducts: FuelProduct[];
  linkableProducts: FuelProduct[];
  tanks: Tank[];
  onSaved: () => Promise<void>;
  onError: (msg: string | null) => void;
}) {
  const configured = Boolean(nozzle.fuel_product_id && nozzle.current_tank_id);
  const [productId, setProductId] = useState("");
  const [tankId, setTankId] = useState("");
  const [linking, setLinking] = useState(false);

  const filteredTanks = useMemo(
    () => tanks.filter((t) => t.fuel_product_id === productId),
    [tanks, productId]
  );

  const productName = (id: string | null) =>
    allFuelProducts.find((p) => p.id === id)?.name ?? "Fuel";

  useEffect(() => {
    if (configured) return;
    if (linkableProducts.length === 0) {
      setProductId("");
      setTankId("");
      return;
    }
    setProductId((prev) => {
      if (prev && linkableProducts.some((p) => p.id === prev)) return prev;
      return linkableProducts[0].id;
    });
  }, [configured, linkableProducts]);

  useEffect(() => {
    if (configured || !productId) return;
    setTankId((prev) => {
      if (prev && filteredTanks.some((t) => t.id === prev)) return prev;
      return filteredTanks[0]?.id ?? "";
    });
  }, [configured, productId, filteredTanks]);

  const canLink = Boolean(productId && tankId);

  return (
    <li className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <span className="w-24 shrink-0 font-medium">{label}</span>
      {configured ? (
        <span className="text-green-700">
          Linked to {productName(nozzle.fuel_product_id)} · tank{" "}
          {tanks.find((t) => t.id === nozzle.current_tank_id)?.tank_number ?? "?"}
        </span>
      ) : linkableProducts.length === 0 ? (
        <span className="text-sm text-gray-500">Set fuel price and add a matching tank first.</span>
      ) : (
        <>
          <select
            className="h-9 min-w-[8rem] rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-900"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            aria-label={`${label} fuel product`}
          >
            {linkableProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            className="h-9 min-w-[8rem] rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-900"
            value={tankId}
            onChange={(e) => setTankId(e.target.value)}
            aria-label={`${label} tank`}
          >
            {filteredTanks.length === 0 ? (
              <option value="">No tank for this product</option>
            ) : (
              filteredTanks.map((t) => (
                <option key={t.id} value={t.id}>
                  Tank {t.tank_number}
                </option>
              ))
            )}
          </select>
          <Button
            type="button"
            size="default"
            variant="outline"
            className="bg-brand text-white hover:bg-brand/90 disabled:bg-gray-200 disabled:text-gray-500"
            disabled={!canLink || linking}
            onClick={async () => {
              if (!canLink) return;
              setLinking(true);
              onError(null);
              const supabase = createClient();
              const { error } = await supabase.rpc("configure_nozzle", {
                p_organisation_id: orgId,
                p_nozzle_id: nozzle.id,
                p_fuel_product_id: productId,
                p_tank_id: tankId,
              });
              setLinking(false);
              if (error) {
                onError(error.message);
                return;
              }
              await onSaved();
            }}
          >
            {linking ? "Linking…" : "Link tank"}
          </Button>
          {!canLink && productId && filteredTanks.length === 0 && (
            <span className="text-xs text-red-600">Add a tank for this fuel product above.</span>
          )}
        </>
      )}
    </li>
  );
}
