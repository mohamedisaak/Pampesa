import { redirect } from "next/navigation";
import { DashboardNavHydrate } from "@/components/layout/dashboard-nav-context";
import { DashboardShellLayout } from "@/components/layout/dashboard-shell-layout";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();

  const { count: orgMembershipCount } = await supabase
    .from("organisation_members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("status", "active");

  return (
    <DashboardShellLayout userEmail={user.email} userName={profile?.full_name ?? null}>
      <DashboardNavHydrate partial={{ orgMembershipCount: orgMembershipCount ?? 0 }} />
      {children}
    </DashboardShellLayout>
  );
}