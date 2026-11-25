import { redirect } from "next/navigation";
import { CreateOrganisationForm } from "@/components/org/create-organisation-form";
import { AuthShell } from "@/components/layout/auth-shell";
import { createClient } from "@/lib/supabase/server";

export default async function OrganisationOnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const { data: memberships } = await supabase
    .from("organisation_members")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1);

  if (memberships && memberships.length > 0) {
    redirect("/dashboard");
  }

  return (
    <AuthShell
      title="Set up your organisation"
      description="Create your business. Next you will add a station, enter tank stock, and any opening debt — then track profit from sales."
    >
      <CreateOrganisationForm />
    </AuthShell>
  );
}