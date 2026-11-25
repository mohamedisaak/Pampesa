import { notFound } from "next/navigation";
import { DashboardNavHydrate } from "@/components/layout/dashboard-nav-context";
import { createClient } from "@/lib/supabase/server";

type Props = {
  children: React.ReactNode;
  params: Promise<{ orgId: string; stationId: string }>;
};

export default async function StationDashboardLayout({ children, params }: Props) {
  const { orgId, stationId } = await params;
  const supabase = await createClient();

  const { data: station, error: stationError } = await supabase
    .from("stations")
    .select("id, name, station_code")
    .eq("id", stationId)
    .eq("organisation_id", orgId)
    .maybeSingle();

  if (stationError || !station) {
    notFound();
  }

  return (
    <>
      <DashboardNavHydrate
        partial={{
          stationId,
          stationName: station.name,
          stationCode: station.station_code,
        }}
      />
      {children}
    </>
  );
}