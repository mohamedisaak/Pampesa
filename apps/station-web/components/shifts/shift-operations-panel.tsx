"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { meterReadingSchema, moneySchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

type Employee = { id: string; full_name: string; employee_number: string };
type Machine = { id: string; name: string; machine_number: string };
type Nozzle = {
  id: string;
  machine_id: string;
  nozzle_number: number;
  fuel_product_id: string | null;
};
type OpenShift = {
  id: string;
  shift_number: string;
  employee_id: string;
  status: string;
  opening_m_pesa_balance: string;
  opening_cash_balance: string | null;
  start_time: string;
};
type MachineAssignment = { id: string; shift_id: string; machine_id: string };
type NozzleAssignment = {
  id: string;
  shift_id: string;
  nozzle_id: string;
  opening_reading: string;
  closing_reading: string | null;
  status: string;
};

type Props = {
  orgId: string;
  stationId: string;
  allowShiftEntry: boolean;
  employees: Employee[];
  machines: Machine[];
  nozzles: Nozzle[];
  openShifts: OpenShift[];
  machineAssignments: MachineAssignment[];
  nozzleAssignments: NozzleAssignment[];
  lastClosingByNozzle: Record<string, string>;
};

const openShiftSchema = z.object({
  employeeId: z.string().uuid(),
  openingMpesa: moneySchema,
  openingCash: z.union([z.literal(""), moneySchema]),
});

const readingSchema = z.object({
  openingReading: meterReadingSchema,
});

export function ShiftOperationsPanel({
  orgId,
  stationId,
  allowShiftEntry,
  employees,
  machines,
  nozzles,
  openShifts,
  machineAssignments,
  nozzleAssignments,
  lastClosingByNozzle,
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const employeeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of employees) map.set(e.id, `${e.full_name} (${e.employee_number})`);
    return map;
  }, [employees]);

  const configuredNozzles = nozzles.filter((n) => n.fuel_product_id);

  const openForm = useForm<z.infer<typeof openShiftSchema>>({
    resolver: zodResolver(openShiftSchema),
    defaultValues: { employeeId: employees[0]?.id ?? "", openingMpesa: "0", openingCash: "" },
  });

  async function refresh() {
    router.refresh();
  }

  async function openShift(values: z.infer<typeof openShiftSchema>) {
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("open_attendant_shift", {
      p_organisation_id: orgId,
      p_station_id: stationId,
      p_employee_id: values.employeeId,
      p_opening_m_pesa_balance: Number(values.openingMpesa),
      p_opening_cash_balance: values.openingCash ? Number(values.openingCash) : null,
      p_shift_type: "regular",
    });
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    openForm.reset({ employeeId: values.employeeId, openingMpesa: "0", openingCash: "" });
    await refresh();
  }

  return (
    <div className="space-y-8">
      {error && <p className="text-sm text-red-400">{error}</p>}

      {!allowShiftEntry && (
        <p className="rounded-lg border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
          Shift opening and nozzle readings are captured on the attendant mobile app. This view is read-only
          for supervisors.
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Open attendant shift</h2>
        <p className="text-sm text-muted-foreground">
          Each attendant gets their own shift with an opening M-Pesa till balance.
        </p>
        {allowShiftEntry && (
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={openForm.handleSubmit(openShift)}
        >
          <select
            className="h-10 rounded-md border border-input bg-muted/40 px-3 text-sm text-foreground sm:col-span-2"
            {...openForm.register("employeeId")}
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name} ({e.employee_number})
              </option>
            ))}
          </select>
          <Input placeholder="Opening M-Pesa (KES)" {...openForm.register("openingMpesa")} />
          <Input placeholder="Opening cash optional" {...openForm.register("openingCash")} />
          <Button type="submit" className="sm:col-span-2" disabled={openForm.formState.isSubmitting}>
            Open shift
          </Button>
        </form>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Active shifts</h2>
        {openShifts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No open shifts. Open one above.</p>
        ) : (
          openShifts.map((shift) => (
            <ShiftCard
              key={shift.id}
              orgId={orgId}
              allowShiftEntry={allowShiftEntry}
              shift={shift}
              employeeLabel={employeeNameById.get(shift.employee_id) ?? "Attendant"}
              machines={machines}
              nozzles={configuredNozzles}
              machineAssignments={machineAssignments.filter((m) => m.shift_id === shift.id)}
              nozzleAssignments={nozzleAssignments.filter((n) => n.shift_id === shift.id)}
              otherOpenShifts={openShifts.filter(
                (s) => s.id !== shift.id && (s.status === "open" || s.status === "reopened")
              )}
              lastClosingByNozzle={lastClosingByNozzle}
              onError={setError}
              onChanged={refresh}
            />
          ))
        )}
      </section>
    </div>
  );
}

function ShiftCard({
  orgId,
  allowShiftEntry,
  shift,
  employeeLabel,
  machines,
  nozzles,
  machineAssignments,
  nozzleAssignments,
  otherOpenShifts,
  lastClosingByNozzle,
  onError,
  onChanged,
}: {
  orgId: string;
  allowShiftEntry: boolean;
  shift: OpenShift;
  employeeLabel: string;
  machines: Machine[];
  nozzles: Nozzle[];
  machineAssignments: MachineAssignment[];
  nozzleAssignments: NozzleAssignment[];
  otherOpenShifts: OpenShift[];
  lastClosingByNozzle: Record<string, string>;
  onError: (msg: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const assignedMachineIds = new Set(machineAssignments.map((m) => m.machine_id));
  const assignedNozzleIds = new Set(
    nozzleAssignments.filter((n) => n.status === "active").map((n) => n.nozzle_id)
  );

  return (
    <div className="rounded-lg border border-border bg-muted/15 p-4">
      <p className="font-medium">
        {shift.shift_number} — {employeeLabel}
        <span className="ml-2 text-xs font-normal uppercase text-muted-foreground">{shift.status}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        M-Pesa opening: {shift.opening_m_pesa_balance} KES
        {shift.opening_cash_balance ? ` · Cash: ${shift.opening_cash_balance}` : ""}
      </p>

      <div className="mt-4 space-y-2">
        <p className="text-sm font-medium">Machines (max 2 attendants per pump)</p>
        <ul className="text-sm text-foreground">
          {machineAssignments.map((a) => {
            const machine = machines.find((m) => m.id === a.machine_id);
            return (
              <li key={a.id}>
                {machine?.name ?? a.machine_id} ({machine?.machine_number})
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          {allowShiftEntry &&
          machines
            .filter((m) => !assignedMachineIds.has(m.id))
            .map((m) => (
              <Button
                key={m.id}
                type="button"
                size="default"
                variant="outline"
                onClick={async () => {
                  onError(null);
                  const supabase = createClient();
                  const { error } = await supabase.rpc("assign_shift_machine", {
                    p_organisation_id: orgId,
                    p_shift_id: shift.id,
                    p_machine_id: m.id,
                  });
                  if (error) onError(error.message);
                  else await onChanged();
                }}
              >
                Assign {m.name}
              </Button>
            ))}
        </div>
      </div>

      <NozzleSection
        orgId={orgId}
        allowShiftEntry={allowShiftEntry}
        shiftId={shift.id}
        nozzles={nozzles.filter((n) => assignedMachineIds.has(n.machine_id))}
        assignedNozzleIds={assignedNozzleIds}
        nozzleAssignments={nozzleAssignments}
        otherOpenShifts={otherOpenShifts}
        lastClosingByNozzle={lastClosingByNozzle}
        onError={onError}
        onChanged={onChanged}
      />
    </div>
  );
}

function NozzleSection({
  orgId,
  allowShiftEntry,
  shiftId,
  nozzles,
  assignedNozzleIds,
  nozzleAssignments,
  otherOpenShifts,
  lastClosingByNozzle,
  onError,
  onChanged,
}: {
  orgId: string;
  allowShiftEntry: boolean;
  shiftId: string;
  nozzles: Nozzle[];
  assignedNozzleIds: Set<string>;
  nozzleAssignments: NozzleAssignment[];
  otherOpenShifts: OpenShift[];
  lastClosingByNozzle: Record<string, string>;
  onError: (msg: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const readingForm = useForm<z.infer<typeof readingSchema>>({
    resolver: zodResolver(readingSchema),
    defaultValues: { openingReading: "" },
  });
  const [pickNozzle, setPickNozzle] = useState(nozzles[0]?.id ?? "");
  const expectedOpening = lastClosingByNozzle[pickNozzle];

  useEffect(() => {
    const last = lastClosingByNozzle[pickNozzle];
    if (last) readingForm.setValue("openingReading", last);
  }, [pickNozzle, lastClosingByNozzle, readingForm]);

  return (
    <div className="mt-4 space-y-2">
      <p className="text-sm font-medium">Nozzle allocation & opening readings</p>
      <ul className="space-y-1 text-sm">
        {nozzleAssignments
          .filter((a) => a.status === "active")
          .map((a) => {
            const nozzle = nozzles.find((n) => n.id === a.nozzle_id);
            return (
              <li key={a.id}>
                Nozzle {nozzle?.nozzle_number ?? "?"} — opening {a.opening_reading} L
                {allowShiftEntry && otherOpenShifts.length > 0 && (
                  <HandoverControl
                    assignmentId={a.id}
                    orgId={orgId}
                    otherShifts={otherOpenShifts}
                    onError={onError}
                    onChanged={onChanged}
                  />
                )}
              </li>
            );
          })}
      </ul>
      {allowShiftEntry && nozzles.some((n) => !assignedNozzleIds.has(n.id)) && (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={readingForm.handleSubmit(async (values) => {
            onError(null);
            if (!pickNozzle) return;
            const supabase = createClient();
            const { error } = await supabase.rpc("assign_shift_nozzle", {
              p_organisation_id: orgId,
              p_shift_id: shiftId,
              p_nozzle_id: pickNozzle,
              p_opening_reading: Number(values.openingReading),
            });
            if (error) onError(error.message);
            else {
              readingForm.reset();
              await onChanged();
            }
          })}
        >
          <select
            className="h-10 rounded-md border border-input bg-muted/40 px-3 text-sm text-foreground"
            value={pickNozzle}
            onChange={(e) => {
              const id = e.target.value;
              setPickNozzle(id);
              const last = lastClosingByNozzle[id];
              if (last) readingForm.setValue("openingReading", last);
            }}
          >
            {nozzles
              .filter((n) => !assignedNozzleIds.has(n.id))
              .map((n) => (
                <option key={n.id} value={n.id}>
                  Nozzle {n.nozzle_number}
                </option>
              ))}
          </select>
          {expectedOpening ? (
            <p className="w-full text-xs text-amber-800 sm:w-auto">
              Opening must match last closing: {expectedOpening} L
            </p>
          ) : (
            <p className="w-full text-xs text-muted-foreground sm:w-auto">
              No previous closing on file for this nozzle.
            </p>
          )}
          <Input className="w-36" placeholder="Opening L" {...readingForm.register("openingReading")} />
          <Button type="submit" disabled={readingForm.formState.isSubmitting}>
            Record opening
          </Button>
        </form>
      )}
    </div>
  );
}

function HandoverControl({
  orgId,
  assignmentId,
  otherShifts,
  onError,
  onChanged,
}: {
  orgId: string;
  assignmentId: string;
  otherShifts: OpenShift[];
  onError: (msg: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const [toShiftId, setToShiftId] = useState(otherShifts[0]?.id ?? "");
  const [reading, setReading] = useState("");

  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-1 text-xs">
      Handover to
      <select
        className="h-8 rounded-md border border-input bg-muted/40 px-1 text-foreground"
        value={toShiftId}
        onChange={(e) => setToShiftId(e.target.value)}
      >
        {otherShifts.map((s) => (
          <option key={s.id} value={s.id}>
            {s.shift_number}
          </option>
        ))}
      </select>
      <Input className="h-8 w-24" placeholder="Litres" value={reading} onChange={(e) => setReading(e.target.value)} />
      <Button
        type="button"
        size="default"
        variant="outline"
        className="h-8"
        onClick={async () => {
          onError(null);
          const value = Number(reading);
          if (!toShiftId || Number.isNaN(value)) {
            onError("Enter handover reading and receiving shift");
            return;
          }
          const supabase = createClient();
          const { error } = await supabase.rpc("handover_shift_nozzle", {
            p_organisation_id: orgId,
            p_assignment_id: assignmentId,
            p_handover_reading: value,
            p_to_shift_id: toShiftId,
            p_to_opening_reading: value,
          });
          if (error) onError(error.message);
          else await onChanged();
        }}
      >
        Handover
      </Button>
    </span>
  );
}