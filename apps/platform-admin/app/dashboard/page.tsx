import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export default async function PlatformDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const { data: platformProfile } = await supabase
    .from("platform_profiles")
    .select("id, status, platform_roles (code, name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (!platformProfile) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Access denied</CardTitle>
            <CardDescription>
              Your account is not a Pampesa platform administrator. Customer station owners
              should use the station web app.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/auth/login" className="text-brand underline">
              Back to sign in
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  const rawRole = platformProfile.platform_roles;
  const role = Array.isArray(rawRole) ? rawRole[0] : rawRole;

  const { data: organisations, error } = await supabase
    .from("organisations")
    .select("id, name, status")
    .order("name")
    .limit(50);

  if (error) {
    return <p className="p-6 text-red-600">{error.message}</p>;
  }

  return (
    <main className="min-h-screen p-6">
      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <CardTitle>Platform dashboard</CardTitle>
          <CardDescription>
            Role: {role?.name ?? "Unknown"} — organisation list (no customer financials in Phase
            1).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {(organisations ?? []).map((org) => (
              <li key={org.id} className="rounded border p-2">
                {org.name} <span className="text-gray-500">({org.status})</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </main>
  );
}