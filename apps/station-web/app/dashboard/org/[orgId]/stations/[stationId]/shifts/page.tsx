import { notFound, redirect } from "next/navigation";
import { MigrationRequiredNotice } from "@/components/station/migration-required-notice";
import { ShiftOperationsPanel } from "@/components/shifts/shift-operations-panel";
import { loadStationShiftBundle } from "@/lib/station-shift-data";
import { canEnterShiftData, fetchOrgPermissions } from "@/lib/org-permissions";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationShiftsPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const permissions = await fetchOrgPermissions(supabase, orgId);
  const allowShiftEntry = canEnterShiftData(permissions);

  const bundle = await loadStationShiftBundle(supabase, orgId, stationId, {
    shiftStatuses: ["open", "reopened"],
  });

  if (!bundle) notFound();

  const { stationEmployees, migrationError } = bundle;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900">Shifts</h1>
          <p className="text-sm text-slate-500">Open and close shifts with a cash count</p>
        </div>
        <a
          href="#open-shift"
          className="inline-flex h-9 items-center rounded-lg bg-[#2f6fed] px-3 text-sm font-medium text-white"
        >
          Open shift
        </a>
      </div>
      <div className="flex gap-2 text-sm">
        <span className="rounded-lg bg-[#2f6fed] px-3 py-1.5 font-medium text-white">Sessions</span>
        <a href={`/dashboard/org/${orgId}/stations/${stationId}/reconciliation`} className="rounded-lg bg-white px-3 py-1.5 font-medium text-slate-600 ring-1 ring-slate-200">
          Close & reconcile
        </a>
      </div>
      <div id="open-shift" className="rounded-2xl border border-slate-200 bg-white p-5">
        {migrationError && (
          <MigrationRequiredNotice
            summary="Shifts need the Phase 3 migration. Apply the latest migration, then reload."
            detail={migrationError}
          />
        )}
        {stationEmployees.length === 0 ? (
          <p className="text-sm text-slate-500">
            Assign employees to this station in settings before opening shifts.
          </p>
        ) : (
          <ShiftOperationsPanel
            orgId={orgId}
            stationId={stationId}
            allowShiftEntry={allowShiftEntry}
            employees={stationEmployees}
            machines={bundle.machines}
            nozzles={bundle.nozzles}
            openShifts={bundle.shifts}
            machineAssignments={bundle.machineAssignments}
            nozzleAssignments={bundle.nozzleAssignments}
            lastClosingByNozzle={bundle.lastClosingByNozzle}
          />
        )}
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-800">Shift timings</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          <li className="flex items-center justify-between py-3">
            <span>
              <span className="font-medium text-slate-800">Daytime</span>
              <span className="mt-0.5 block text-xs text-slate-400">6:00 AM – 6:00 PM</span>
            </span>
          </li>
          <li className="flex items-center justify-between py-3">
            <span>
              <span className="font-medium text-slate-800">Night</span>
              <span className="mt-0.5 block text-xs text-slate-400">6:00 PM – 6:00 AM</span>
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}