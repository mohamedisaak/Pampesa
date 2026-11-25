"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { litresSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TankStockVisual } from "@/components/inventory/tank-stock-visual";
import { createClient } from "@/lib/supabase/client";
import { formatStationDateTime } from "@/lib/format-station-datetime";

export type TankInventoryRow = {
  id: string;
  tank_number: string;
  fuel_label: string;
  capacity_litres: string;
  current_stock_litres: string;
};

export type TankMovementRow = {
  id: string;
  kind: string;
  litres_delta: string;
  delivery_reference: string | null;
  note: string | null;
  created_at: string;
  tank_number: string;
};

export type FuelSupplierOption = { id: string; name: string };

export function InventoryPanel({
  orgId,
  stationId,
  tanks,
  movements,
  fuelSuppliers,
  showVisual = true,
}: {
  orgId: string;
  stationId: string;
  tanks: TankInventoryRow[];
  movements: TankMovementRow[];
  fuelSuppliers: FuelSupplierOption[];
  showVisual?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [deliveryTankId, setDeliveryTankId] = useState(tanks[0]?.id ?? "");
  const [deliveryLitres, setDeliveryLitres] = useState("");
  const [deliveryRef, setDeliveryRef] = useState("");
  const [deliverySupplierId, setDeliverySupplierId] = useState(fuelSuppliers[0]?.id ?? "");
  const [adjustTankId, setAdjustTankId] = useState(tanks[0]?.id ?? "");
  const [adjustLitres, setAdjustLitres] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  async function refresh() {
    router.refresh();
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }

  return (
    <div className="space-y-8">
      {error && <p className="text-sm text-red-600">{error}</p>}

      {showVisual ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Tank stock</h2>
          {tanks.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add tanks in station setup first.</p>
          ) : (
            <TankStockVisual tanks={tanks} />
          )}
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Receive delivery</h2>
        <p className="text-sm text-gray-600">
          Adds litres to the tank immediately. Record before reconciling the shift that follows the delivery.
        </p>
        <DeliveryForm
          tanks={tanks}
          fuelSuppliers={fuelSuppliers}
          deliveryTankId={deliveryTankId}
          setDeliveryTankId={setDeliveryTankId}
          deliverySupplierId={deliverySupplierId}
          setDeliverySupplierId={setDeliverySupplierId}
          deliveryLitres={deliveryLitres}
          setDeliveryLitres={setDeliveryLitres}
          deliveryRef={deliveryRef}
          setDeliveryRef={setDeliveryRef}
          disabled={tanks.length === 0}
          onSubmit={async () => {
            const parsed = litresSchema.safeParse(deliveryLitres.trim());
            if (!parsed.success || !deliveryTankId) {
              setError("Choose a tank and enter litres.");
              return;
            }
            const supabase = createClient();
            const { error: rpcError } = await supabase.rpc("record_fuel_delivery", {
              p_organisation_id: orgId,
              p_station_id: stationId,
              p_tank_id: deliveryTankId,
              p_litres: Number(parsed.data),
              p_reference: deliveryRef.trim() || undefined,
              p_supplier_id: deliverySupplierId || undefined,
            });
            if (rpcError) {
              setError(rpcError.message);
              return;
            }
            setDeliveryLitres("");
            setDeliveryRef("");
          }}
          run={run}
        />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Stock adjustment</h2>
        <p className="text-sm text-gray-600">
          Signed litres: use <strong>-25</strong> to remove, <strong>10</strong> to add (e.g. dip variance write-off).
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <select
            className="rounded-md border px-2 py-2 text-sm sm:col-span-2"
            value={adjustTankId}
            onChange={(e) => setAdjustTankId(e.target.value)}
            disabled={tanks.length === 0}
          >
            {tanks.map((t) => (
              <option key={t.id} value={t.id}>
                Tank {t.tank_number} ({t.fuel_label})
              </option>
            ))}
          </select>
          <Input
            placeholder="Litres (+/−)"
            value={adjustLitres}
            onChange={(e) => setAdjustLitres(e.target.value)}
          />
          <Input placeholder="Reason" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} />
          <Button
            type="button"
            variant="outline"
            className="sm:col-span-2"
            disabled={tanks.length === 0}
            onClick={() =>
              run(async () => {
                const trimmed = adjustLitres.trim();
                if (!/^-?\d+(\.\d{1,3})?$/.test(trimmed) || Number(trimmed) === 0) {
                  setError("Enter a non-zero adjustment in litres.");
                  return;
                }
                const supabase = createClient();
                const { error: rpcError } = await supabase.rpc("record_tank_adjustment", {
                  p_organisation_id: orgId,
                  p_station_id: stationId,
                  p_tank_id: adjustTankId,
                  p_litres_delta: Number(trimmed),
                  p_reason: adjustReason.trim() || undefined,
                });
                if (rpcError) throw new Error(rpcError.message);
                setAdjustLitres("");
                setAdjustReason("");
              })
            }
          >
            Post adjustment
          </Button>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Recent movements</h2>
        {movements.length === 0 ? (
          <p className="text-sm text-gray-600">No deliveries or adjustments yet.</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
            {movements.map((m) => (
              <li key={m.id} className="border-b py-1">
                Tank {m.tank_number}: {m.kind.replaceAll("_", " ")} {m.litres_delta} L
                {m.delivery_reference ? ` · ${m.delivery_reference}` : ""}
                {m.note ? ` — ${m.note}` : ""}
                <span className="text-muted-foreground"> · {formatStationDateTime(m.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DeliveryForm({
  tanks,
  fuelSuppliers,
  deliveryTankId,
  setDeliveryTankId,
  deliverySupplierId,
  setDeliverySupplierId,
  deliveryLitres,
  setDeliveryLitres,
  deliveryRef,
  setDeliveryRef,
  disabled,
  onSubmit,
  run,
}: {
  tanks: TankInventoryRow[];
  fuelSuppliers: FuelSupplierOption[];
  deliveryTankId: string;
  setDeliveryTankId: (v: string) => void;
  deliverySupplierId: string;
  setDeliverySupplierId: (v: string) => void;
  deliveryLitres: string;
  setDeliveryLitres: (v: string) => void;
  deliveryRef: string;
  setDeliveryRef: (v: string) => void;
  disabled: boolean;
  onSubmit: () => Promise<void>;
  run: (action: () => Promise<void>) => Promise<void>;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <select
        className="rounded-md border px-2 py-2 text-sm sm:col-span-2"
        value={deliveryTankId}
        onChange={(e) => setDeliveryTankId(e.target.value)}
        disabled={disabled}
      >
        {tanks.map((t) => (
          <option key={t.id} value={t.id}>
            Tank {t.tank_number} — {t.fuel_label}
          </option>
        ))}
      </select>
      {fuelSuppliers.length > 0 && (
        <select
          className="rounded-md border px-2 py-2 text-sm sm:col-span-2"
          value={deliverySupplierId}
          onChange={(e) => setDeliverySupplierId(e.target.value)}
          disabled={disabled}
        >
          <option value="">Fuel supplier (optional)</option>
          {fuelSuppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      <Input placeholder="Litres received" value={deliveryLitres} onChange={(e) => setDeliveryLitres(e.target.value)} />
      <Input placeholder="Delivery note / D-note" value={deliveryRef} onChange={(e) => setDeliveryRef(e.target.value)} />
      <Button
        type="button"
        className="bg-brand text-white sm:col-span-2"
        disabled={disabled}
        onClick={() => run(onSubmit)}
      >
        Record delivery
      </Button>
    </div>
  );
}