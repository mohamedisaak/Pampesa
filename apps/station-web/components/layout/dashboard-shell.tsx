"use client";

import { PumpShell } from "@/components/pump/pump-shell";

type DashboardShellProps = {
  children: React.ReactNode;
  userEmail?: string | null;
  userName?: string | null;
};

export function DashboardShell({ children, userEmail, userName }: DashboardShellProps) {
  return (
    <PumpShell userEmail={userEmail} userName={userName}>
      {children}
    </PumpShell>
  );
}
