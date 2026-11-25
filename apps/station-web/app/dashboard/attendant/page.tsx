import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function AttendantMobilePage() {
  return (
    <div className="mx-auto max-w-lg pt-8">
      <Card>
        <CardHeader>
          <CardTitle>Pampesa mobile app</CardTitle>
          <CardDescription>
            Your account is set up for pump attendants. Open and close shifts, enter nozzle readings,
            record credit sales, and submit for supervisor approval in the mobile app — not this website.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>
            Ask your station manager to send a mobile invite if you have not signed in on your phone yet.
            Use the same email address on the employee record.
          </p>
          <p>
            From the project folder, managers run{" "}
            <code className="rounded bg-muted px-1">pnpm --filter @pampesa/mobile dev</code> and scan the QR
            code with Expo Go.
          </p>
          <Button asChild variant="outline">
            <Link href="/auth/sign-out">Sign out</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}