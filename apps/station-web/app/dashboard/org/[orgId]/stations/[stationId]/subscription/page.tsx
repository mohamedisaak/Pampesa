import { redirect } from "next/navigation";

type Props = { params: Promise<{ orgId: string; stationId: string }> };

export default async function Page({ params }: Props) {
  const { orgId } = await params;
  redirect(`/dashboard/org/${orgId}/subscription`);
}