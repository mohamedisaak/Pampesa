"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/layout/auth-shell";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setStatus("loading");
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push(`/auth/login?next=/invite/${params.token}`);
      return;
    }

    const { data: orgId, error: rpcError } = await supabase.rpc("accept_organisation_invitation", {
      p_token: params.token,
    });

    if (rpcError) {
      setStatus("error");
      setError(rpcError.message);
      return;
    }

    setStatus("done");
    router.push(`/dashboard/org/${orgId}`);
    router.refresh();
  }

  useEffect(() => {
    void accept();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.token]);

  const statusLine =
    status === "loading"
      ? "Accepting invitation…"
      : status === "done"
        ? "Welcome — redirecting…"
        : status === "error"
          ? "Could not accept invitation"
          : "Organisation invitation";

  return (
    <AuthShell title="Organisation invitation" description={statusLine}>
      <div className="space-y-3">
        {error && <p className="text-sm text-red-400">{error}</p>}
        {status === "error" && (
          <Button onClick={() => accept()}>
            Try again
          </Button>
        )}
        <Link href="/dashboard" className="block text-sm text-brand underline">
          Go to dashboard
        </Link>
      </div>
    </AuthShell>
  );
}