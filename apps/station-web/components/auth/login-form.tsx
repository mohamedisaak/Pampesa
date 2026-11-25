"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { emailSchema, passwordSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/dashboard";
  const [error, setError] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (searchParams.get("error") === "auth_callback") {
      setError(
        "That email confirmation link is invalid or expired. Sign in after confirming, or request a new confirmation email below."
      );
    }
  }, [searchParams]);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setError(null);
    setResendMessage(null);
    const supabase = createClient();
    const email = values.email.trim().toLowerCase();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password: values.password,
    });
    if (signInError) {
      setError(signInError.message);
      return;
    }
    if (!data.session) {
      setError("No active session. Confirm your email if you recently signed up, then try again.");
      return;
    }
    // Full navigation so middleware/server reads the new auth cookies.
    window.location.assign(next);
  }

  async function resendConfirmationEmail() {
    setResendMessage(null);
    setError(null);
    const email = form.getValues("email").trim().toLowerCase();
    if (!email) {
      setError("Enter your email above, then click resend.");
      return;
    }
    setResending(true);
    const supabase = createClient();
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email,
    });
    setResending(false);
    if (resendError) {
      setError(resendError.message);
      return;
    }
    setResendMessage(`If ${email} is registered and unconfirmed, we sent a new confirmation link. Check your inbox and spam.`);
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex w-full max-w-sm flex-col gap-4">
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="email">
          Email
        </label>
        <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
        {form.formState.errors.email && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.email.message}</p>
        )}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="password">
          Password
        </label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          {...form.register("password")}
        />
        {form.formState.errors.password && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.password.message}</p>
        )}
      </div>
      {error && (
        <div className="text-sm text-red-600">
          <p>{error}</p>
          {error.toLowerCase().includes("not confirmed") && (
            <div className="mt-2 space-y-2 text-muted-foreground">
              <p>
                Your account exists but the email is not verified yet. Open the confirmation email
                and click the link, then sign in again.
              </p>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={resending}
                onClick={resendConfirmationEmail}
              >
                {resending ? "Sending…" : "Resend confirmation email"}
              </Button>
              <Link href="/auth/sign-up/check-email" className="text-brand underline">
                What to do next
              </Link>
            </div>
          )}
          {error.toLowerCase().includes("invalid login credentials") && (
            <div className="mt-2 space-y-2 text-muted-foreground">
              <p>
                Supabase does not recognize this email and password together. That usually means the
                password typed is not the one saved for this account (easy to misremember after sign-up).
              </p>
              <Link
                href={`/auth/forgot-password?email=${encodeURIComponent(form.getValues("email").trim())}`}
                className="text-brand underline"
              >
                Reset password by email
              </Link>
            </div>
          )}
        </div>
      )}
      {resendMessage && <p className="text-sm text-green-700">{resendMessage}</p>}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        Sign in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/auth/forgot-password" className="text-brand underline">
          Forgot your password?
        </Link>
      </p>
      <p className="text-center text-sm text-muted-foreground">
        No account?{" "}
        <Link href="/auth/sign-up" className="text-brand underline">
          Create one
        </Link>
      </p>
    </form>
  );
}