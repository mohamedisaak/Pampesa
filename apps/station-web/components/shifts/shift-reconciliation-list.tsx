"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import Link from "next/link";
import { formatStationDateTime } from "@/lib/format-station-datetime";
import {
  ShiftReconciliationPanel,
  type CreditCustomerOption,
  type CreditSaleRow,
  type CustomerPaymentRow,
  type FuelProductOption,
  type ReconciliationSnapshot,
  type ShiftTankDipRow,
  type StationTankOption,
  type TillMovementRow,
} from "@/components/shifts/shift-reconciliation-panel";

type ShiftRow = {
  id: string;
  shift_number: string;
  employee_id: string;
  status: string;
  opening_m_pesa_balance: string;
  opening_cash_balance: string | null;
  start_time: string;
};

type NozzleAssignment = {
  id: string;
  shift_id: string;
  nozzle_id: string;
  opening_reading: string;
  closing_reading: string | null;
  status: string;
};

type Nozzle = {
  id: string;
  nozzle_number: number;
};

type Props = {
  orgId: string;
  stationId: string;
  allowShiftEntry: boolean;
  allowShiftReview: boolean;
  employeeNameById: Map<string, string>;
  shifts: ShiftRow[];
  nozzleAssignments: NozzleAssignment[];
  nozzles: Nozzle[];
  tillMovements: TillMovementRow[];
  creditSales: CreditSaleRow[];
  customerPayments: CustomerPaymentRow[];
  reconciliations: Array<ReconciliationSnapshot & { shift_id: string }>;
  reconciliationReady: boolean;
  creditCustomers: CreditCustomerOption[];
  fuelProducts: FuelProductOption[];
  creditCustomersReady: boolean;
  stationTanks: StationTankOption[];
  shiftTankDips: Array<ShiftTankDipRow & { shift_id: string }>;
  inventoryReady: boolean;
};

export function ShiftReconciliationList({
  orgId,
  stationId,
  allowShiftEntry,
  allowShiftReview,
  employeeNameById,
  shifts,
  nozzleAssignments,
  nozzles,
  tillMovements,
  creditSales,
  customerPayments,
  reconciliations,
  reconciliationReady,
  creditCustomers,
  fuelProducts,
  creditCustomersReady,
  stationTanks,
  shiftTankDips,
  inventoryReady,
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    router.refresh();
  }

  const closeable = useMemo(
    () => shifts.filter((s) => ["open", "reopened", "submitted", "approved"].includes(s.status)),
    [shifts]
  );

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-400">{error}</p>}

      {!reconciliationReady && (
        <p className="text-sm text-muted-foreground">
          Apply the Phase 4 reconciliation migration to close shifts here.
        </p>
      )}

      {reconciliationReady && closeable.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
          <p>No shifts waiting to close.</p>
          <p className="mt-2">
            Open a shift and assign nozzles under{" "}
            <Link href={`/dashboard/org/${orgId}/stations/${stationId}/shifts`} className="text-brand underline">
              Shift assignments
            </Link>
            .
          </p>
        </div>
      ) : null}

      {closeable.map((shift) => (
        <article key={shift.id} className="rounded-lg border border-border bg-card/50 p-4">
          <header className="border-b border-border pb-3">
            <p className="font-medium text-foreground">
              {shift.shift_number} — {employeeNameById.get(shift.employee_id) ?? "Attendant"}
            </p>
            <p className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">{shift.status}</p>
            <p className="text-xs text-muted-foreground">
              Started {formatStationDateTime(shift.start_time)} · M-Pesa opening{" "}
              {shift.opening_m_pesa_balance} KES
            </p>
          </header>

          {reconciliationReady && (
            <ShiftReconciliationPanel
              orgId={orgId}
              shiftId={shift.id}
              status={shift.status}
              allowShiftEntry={allowShiftEntry}
              allowShiftReview={allowShiftReview}
              assignments={nozzleAssignments
                .filter((a) => a.shift_id === shift.id)
                .map((assignment) => {
                  const nozzle = nozzles.find((item) => item.id === assignment.nozzle_id);
                  return {
                    id: assignment.id,
                    nozzleLabel: `Nozzle ${nozzle?.nozzle_number ?? "?"}`,
                    openingReading: assignment.opening_reading,
                    closingReading: assignment.closing_reading,
                  };
                })}
              movements={tillMovements.filter((m) => m.shift_id === shift.id)}
              credits={creditSales.filter((c) => c.shift_id === shift.id)}
              customerPayments={customerPayments.filter((p) => p.shift_id === shift.id)}
              creditCustomers={creditCustomers}
              fuelProducts={fuelProducts}
              creditCustomersReady={creditCustomersReady}
              stationTanks={stationTanks}
              tankDips={shiftTankDips.filter((d) => d.shift_id === shift.id)}
              inventoryReady={inventoryReady}
              initialResult={reconciliations.find((r) => r.shift_id === shift.id) ?? null}
              onError={setError}
              onChanged={refresh}
            />
          )}
        </article>
      ))}
    </div>
  );
}