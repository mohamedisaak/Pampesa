"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { organisationNameSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

const schema = z.object({
  name: organisationNameSchema,
  contactEmail: z.string().email().optional().or(z.literal("")),
});

type FormValues = z.infer<typeof schema>;

export function CreateOrganisationForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", contactEmail: "" },
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const supabase = createClient();
    const { data: orgId, error: rpcError } = await supabase.rpc("create_organisation", {
      p_name: values.name,
      p_contact_email: values.contactEmail || null,
    });
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    router.push(orgId ? `/dashboard/org/${orgId}` : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex w-full max-w-md flex-col gap-4">
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="name">
          Organisation name
        </label>
        <Input id="name" {...form.register("name")} placeholder="e.g. Acme Fuels Ltd" />
        {form.formState.errors.name && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.name.message}</p>
        )}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="contactEmail">
          Contact email (optional)
        </label>
        <Input id="contactEmail" type="email" {...form.register("contactEmail")} />
        {form.formState.errors.contactEmail && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.contactEmail.message}</p>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" className="bg-brand text-white" disabled={form.formState.isSubmitting}>
        Create organisation
      </Button>
    </form>
  );
}