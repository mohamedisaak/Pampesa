"use client";

import { useState } from "react";
import { inviteOrganisationMember } from "@/app/actions/invitations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function InviteMemberForm({ orgId }: { orgId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    setMessage(null);
    const result = await inviteOrganisationMember(orgId, formData);
    setPending(false);
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    if ("inviteUrl" in result && result.inviteUrl) {
      setMessage(`Share this link: ${result.inviteUrl}`);
    }
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input name="email" type="email" required placeholder="colleague@example.com" />
        <Button type="submit" className="bg-brand text-white" disabled={pending}>
          Send invite
        </Button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {message && <p className="break-all text-xs text-gray-600">{message}</p>}
    </form>
  );
}