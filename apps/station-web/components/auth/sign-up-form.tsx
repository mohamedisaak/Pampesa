"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { emailSchema, passwordSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authRedirectBaseUrl } from "@/lib/auth-redirect-base";
import { createClient } from "@/lib/supabase/client";

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name"),
  email: emailSchema,
  password: passwordSchema,
});

type SignUpFormValues = z.infer<typeof signUpSchema>;

export function SignUpForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "" },
  });

  async function onSubmit(values: SignUpFormValues) {
    setError(null);
    const supabase = createClient();
    const redirectTo = `${authRedirectBaseUrl()}/auth/callback?next=/onboarding/organisation`;
    const email = values.email.trim().toLowerCase();
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password: values.password,
      options: {
        emailRedirectTo: redirectTo,
        data: { full_name: values.fullName },
      },
    });
    if (signUpError) {
      setError(signUpError.message);
      return;
    }
    if (!data.session) {
      const params = new URLSearchParams({ email });
      router.push(`/auth/sign-up/check-email?${params.toString()}`);
      return;
    }
    router.push("/onboarding/organisation");
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex w-full max-w-sm flex-col gap-4">
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="fullName">
          Full name
        </label>
        <Input id="fullName" autoComplete="name" {...form.register("fullName")} />
        {form.formState.errors.fullName && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.fullName.message}</p>
        )}
      </div>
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
          autoComplete="new-password"
          {...form.register("password")}
        />
        {form.formState.errors.password && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.password.message}</p>
        )}
        <p className="mt-1 text-xs text-gray-500">At least 8 characters</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        Create account
      </Button>
      <p className="text-center text-sm text-gray-600">
        Already have an account?{" "}
        <Link href="/auth/login" className="text-brand underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}