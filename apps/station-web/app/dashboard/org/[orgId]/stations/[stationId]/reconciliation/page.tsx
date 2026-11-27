import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MigrationRequiredNotice } from "@/components/station/migration-required-notice";
import { ShiftReconciliationList } from "@/components/shifts/shift-reconciliation-list";
import { loadStationShiftBundle } from "@/lib/station-shift-data";
import { canEnterShiftData, canReviewShifts, fetchOrgPermissions } from "@/lib/org-permissions";
import { createClient } from "@/lib/supabase/server";
import type { ReconciliationSnapshot } from "@/components/shifts/shift-reconciliation-panel";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationReconciliationPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const permissions = await fetchOrgPermissions(supabase, orgId);
  const allowShiftEntry = canEnterShiftData(permissions);
  const allowShiftReview = canReviewShifts(permissions);

  const bundle = await loadStationShiftBundle(supabase, orgId, stationId, {
    shiftStatuses: ["open", "reopened", "submitted", "approved"],
  });

  if (!bundle) notFound();

  const employeeNameById = new Map(
    bundle.stationEmployees.map((e) => [e.id, `${e.full_name} (${e.employee_number})`])
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>
            Reconciliation — {bundle.station.name} ({bundle.station.station_code})
          </CardTitle>
          <CardDescription>
            {allowShiftEntry
              ? "Close shifts that are still open or awaiting approval."
              : "Review submitted shifts, approve balanced closes, or reopen to send back to the attendant."}{" "}
            Assignments stay on{" "}
            <Link
              href={`/dashboard/org/${orgId}/stations/${stationId}/shifts`}
              className="text-brand underline"
            >
              Shift assignments
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          {bundle.migrationError && (
            <MigrationRequiredNotice
              summary="Reconciliation needs the Phase 4 tables. Apply the latest migration, then reload."
              detail={bundle.migrationError}
            />
          )}
          <ShiftReconciliationList
            orgId={orgId}
            stationId={stationId}
            allowShiftEntry={allowShiftEntry}
            allowShiftReview={allowShiftReview}
            employeeNameById={employeeNameById}
            shifts={bundle.shifts}
            nozzleAssignments={bundle.nozzleAssignments}
            nozzles={bundle.nozzles.map((n) => ({ id: n.id, nozzle_number: n.nozzle_number }))}
            tillMovements={bundle.tillMovements}
            creditSales={bundle.creditSales}
            customerPayments={bundle.customerPayments}
            reconciliations={
              bundle.reconciliations as Array<ReconciliationSnapshot & { shift_id: string }>
            }
            reconciliationReady={!bundle.migrationError}
            creditCustomers={bundle.creditCustomers}
            fuelProducts={bundle.fuelProducts}
            creditCustomersReady={!bundle.creditMigrationError}
            stationTanks={bundle.stationTanks}
            shiftTankDips={bundle.shiftTankDips}
            inventoryReady={!bundle.inventoryMigrationError}
          />
        </CardContent>
      </Card>
    </div>
  );
}