import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AuthShell } from "@/components/layout/auth-shell";

type CheckEmailPageProps = {
  searchParams: Promise<{ email?: string }>;
};

export default async function CheckEmailPage({ searchParams }: CheckEmailPageProps) {
  const { email } = await searchParams;
  const displayEmail = email?.trim() || "your email address";

  return (
    <AuthShell title="Check your inbox" description="One more step to activate your account.">
      <div className="flex flex-col gap-4">
        <div className="rounded-md border border-brand/30 bg-brand/10 p-4 text-sm">
          <p className="font-medium text-brand">Confirmation sent</p>
          <p className="mt-2 text-muted-foreground">
            We sent a link to{" "}
            <span className="font-medium text-foreground">{displayEmail}</span>. Open that email
            and click confirm to verify your address.
          </p>
        </div>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>Open the message in your inbox (check spam if needed).</li>
          <li>Click the confirmation link.</li>
          <li>Return here and sign in with your password.</li>
        </ol>
        <Button asChild>
          <Link href="/auth/login">Go to sign in</Link>
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Wrong address?{" "}
          <Link href="/auth/sign-up" className="text-brand underline">
            Sign up again
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}