import { SignUpForm } from "@/components/auth/sign-up-form";
import { AuthShell } from "@/components/layout/auth-shell";

export default function SignUpPage() {
  return (
    <AuthShell
      title="Create your account"
      description="Station owners and managers — start with your organisation in minutes."
    >
      <SignUpForm />
    </AuthShell>
  );
}