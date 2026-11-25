import Link from "next/link";
import { redirect } from "next/navigation";
import { PAMPESA_APP_NAME } from "@pampesa/shared-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { fetchOrgPermissions, isAttendantOnlyWebUser } from "@/lib/org-permissions";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const { data: memberships } = await supabase
    .from("organisation_members")
    .select(
      `
      id,
      organisation_id,
      organisations (
        id,
        name,
        status
      )
    `
    )
    .eq("user_id", user.id)
    .eq("status", "active");

  if (!memberships || memberships.length === 0) {
    redirect("/onboarding/organisation");
  }

  let attendantOnly = true;
  for (const row of memberships) {
    const perms = await fetchOrgPermissions(supabase, row.organisation_id);
    if (!isAttendantOnlyWebUser(perms)) {
      attendantOnly = false;
      break;
    }
  }
  if (attendantOnly) {
    redirect("/dashboard/attendant");
  }

  if (memberships.length === 1) {
    const raw = memberships[0].organisations;
    const org = Array.isArray(raw) ? raw[0] : raw;
    if (org && typeof org === "object" && "id" in org) {
      redirect(`/dashboard/org/${org.id}`);
    }
  }

  return (
  <>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{PAMPESA_APP_NAME}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Choose a business to open</p>
      </header>
      <div className="mt-8 grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Organisations</CardTitle>
            <CardDescription>Manage stations and team access for each business.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {memberships.map((row) => {
              const raw = row.organisations;
              const org = Array.isArray(raw) ? raw[0] : raw;
              if (!org || typeof org !== "object") return null;
              return (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-4"
                >
                  <div>
                    <p className="font-medium">{org.name}</p>
                    <p className="text-xs text-muted-foreground">Status: {org.status}</p>
                  </div>
                  <Link href={`/dashboard/org/${org.id}`}>
                    <Button variant="outline" size="default">
                      Open
                    </Button>
                  </Link>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
  </>
  );
}