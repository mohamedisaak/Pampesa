import Link from "next/link";
import type { ReactNode } from "react";
import type { PumpSnapshot } from "@/lib/pump-station";
import { getOrgDefaultStationId } from "@/lib/org-default-station";
import { requirePump } from "@/lib/require-pump";
import { createClient } from "@/lib/supabase/server";

export async function renderOrgPumpAdminPage(
  orgId: string,
  render: (data: PumpSnapshot) => ReactNode
) {
  const supabase = await createClient();
  const stationId = await getOrgDefaultStationId(supabase, orgId);
  if (!stationId) {
    return (
      <p className="text-sm text-slate-600">
        Create a station first on the{" "}
        <Link href={`/dashboard/org/${orgId}`} className="font-medium text-[#2f6fed] hover:underline">
          organisation overview
        </Link>
        .
      </p>
    );
  }
  return render(await requirePump(orgId, stationId));
}