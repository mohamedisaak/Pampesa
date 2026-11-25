import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { AuthShell } from "@/components/layout/auth-shell";

type Props = { searchParams: Promise<{ email?: string }> };

export default async function ForgotPasswordPage({ searchParams }: Props) {
  const { email } = await searchParams;

  return (
    <AuthShell title="Reset password" description="We will email you a secure link to choose a new password.">
      <ForgotPasswordForm initialEmail={email ?? ""} />
    </AuthShell>
  );
}