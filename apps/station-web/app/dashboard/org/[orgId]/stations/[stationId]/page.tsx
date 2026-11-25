import { redirect } from "next/navigation";
import { StationHome } from "@/components/pump/station-home";
import { MigrationRequiredNotice } from "@/components/station/migration-required-notice";
import { requirePump } from "@/lib/require-pump";
import { stationNeedsOpeningSetup } from "@/lib/station-setup-status";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function StationDashboardPage({ params }: Props) {
  const { orgId, stationId } = await params;
  const data = await requirePump(orgId, stationId);

  if (stationNeedsOpeningSetup(data.tanks.length, data.openingBalancesRecorded)) {
    redirect(`/dashboard/org/${orgId}/stations/${stationId}/start`);
  }

  return (
    <div className="space-y-4">
      {data.migrationError ? <MigrationRequiredNotice detail={data.migrationError} /> : null}
      <StationHome data={data} />
    </div>
  );
}
