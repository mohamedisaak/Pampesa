"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Receives Supabase session tokens from the native manager app (in the URL hash)
 * and promotes them into the browser cookie session before opening the dashboard.
 */
export function MobileHandoffClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const hash = typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : "";
      const params = new URLSearchParams(hash);
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");

      if (!access_token || !refresh_token) {
        setError("Missing session from the mobile app. Close this screen and try opening the dashboard again.");
        return;
      }

      const next = searchParams.get("next") ?? "/dashboard";
      const target = next.startsWith("/") ? next : `/${next}`;

      const supabase = createClient();
      const { error: sessionError } = await supabase.auth.setSession({
        access_token,
        refresh_token,
      });

      if (cancelled) return;

      if (sessionError) {
        setError(sessionError.message);
        return;
      }

      window.history.replaceState(null, "", "/auth/mobile-handoff");
      router.replace(target);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams]);

  return (
    <main className="flex min-h-[50vh] flex-col items-center justify-center px-6 text-center">
      {error ? (
        <>
          <p className="text-sm font-medium text-slate-900">Could not open the dashboard</p>
          <p className="mt-2 max-w-md text-sm text-slate-600">{error}</p>
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-slate-900">Opening your station dashboard…</p>
          <p className="mt-2 text-sm text-slate-500">One moment.</p>
        </>
      )}
    </main>
  );
}