import { Suspense } from "react";
import { MobileHandoffClient } from "./mobile-handoff-client";

export default function MobileHandoffPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[50vh] flex-col items-center justify-center px-6 text-center">
          <p className="text-sm font-medium text-slate-900">Opening your station dashboard…</p>
        </main>
      }
    >
      <MobileHandoffClient />
    </Suspense>
  );
}