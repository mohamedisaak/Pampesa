"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { stationCodeSchema, stationNameSchema } from "@pampesa/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

const schema = z.object({
  name: stationNameSchema,
  stationCode: stationCodeSchema,
  address: z.string().trim().optional(),
  county: z.string().trim().optional(),
  town: z.string().trim().optional(),
});

type FormValues = z.infer<typeof schema>;

export function CreateStationForm({ orgId }: { orgId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", stationCode: "", address: "", county: "", town: "" },
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const supabase = createClient();
    const { data: stationId, error: rpcError } = await supabase.rpc("create_station", {
      p_organisation_id: orgId,
      p_name: values.name,
      p_station_code: values.stationCode,
      p_address: values.address || null,
      p_county: values.county || null,
      p_town: values.town || null,
    });
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    window.location.assign(`/dashboard/org/${orgId}/stations/${stationId}/start`);
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="name">
          Station name
        </label>
        <Input id="name" {...form.register("name")} placeholder="Main Road Station" />
        {form.formState.errors.name && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.name.message}</p>
        )}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="stationCode">
          Station code
        </label>
        <Input id="stationCode" {...form.register("stationCode")} placeholder="NRB-01" />
        {form.formState.errors.stationCode && (
          <p className="mt-1 text-sm text-red-600">{form.formState.errors.stationCode.message}</p>
        )}
      </div>
      <Button type="submit" className="bg-brand text-white" disabled={form.formState.isSubmitting}>
        Create station
      </Button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}