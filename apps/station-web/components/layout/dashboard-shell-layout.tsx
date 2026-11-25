import { DashboardNavProvider } from "@/components/layout/dashboard-nav-context";
import { DashboardShell } from "@/components/layout/dashboard-shell";

type Props = {
  children: React.ReactNode;
  userEmail?: string | null;
  userName?: string | null;
};

export function DashboardShellLayout({ children, userEmail, userName }: Props) {
  return (
    <DashboardNavProvider>
      <DashboardShell userEmail={userEmail} userName={userName}>
        {children}
      </DashboardShell>
    </DashboardNavProvider>
  );
}