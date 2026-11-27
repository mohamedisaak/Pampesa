"use client";

import Link from "next/link";
import { useState } from "react";
import { emailSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authRedirectBaseUrl } from "@/lib/auth-redirect-base";
import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm({ initialEmail = "" }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email");
      return;
    }
    setPending(true);
    const supabase = createClient();
    const redirectTo = `${authRedirectBaseUrl()}/auth/callback?next=/auth/update-password`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo,
    });
    setPending(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setMessage(
      `If an account exists for ${parsed.data}, we sent a password reset link. Check your inbox and spam. The link opens this app so you can choose a new password.`
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-sm flex-col gap-4">
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="email">
          Email
        </label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {message && <p className="text-sm text-green-700">{message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm text-gray-600">
        <Link href="/auth/login" className="text-brand underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}