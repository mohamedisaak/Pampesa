import Link from "next/link";
import { redirect } from "next/navigation";
import { PAMPESA_APP_NAME } from "@pampesa/shared-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/dashboard");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,hsl(var(--brand)/0.1),transparent_50%)] p-6">
      <Card className="w-full max-w-lg border-border bg-card/95">
        <CardHeader>
          <p className="font-mono text-[10px] tracking-[0.25em] text-brand">STAFF ONLY</p>
          <CardTitle className="text-2xl">{PAMPESA_APP_NAME} Platform</CardTitle>
          <CardDescription>
            SaaS operations — organisations, billing, and support console.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/auth/login">
            <Button className="w-full tracking-wide">Platform sign in</Button>
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}