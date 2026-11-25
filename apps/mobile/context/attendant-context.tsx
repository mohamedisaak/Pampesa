import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "expo-router";
import { createClient } from "@/lib/supabase";
import { parseWorkspace, type AttendantWorkspace } from "@/lib/workspace";
import type { ShiftReconcileResult } from "@/lib/reconcile-result";

export const MOVEMENT_KINDS = [
  { value: "withdrawal", label: "Withdrawal" },
  { value: "fee", label: "M-Pesa fee" },
  { value: "non_sales_receipt", label: "Till top-up" },
  { value: "debt_payment", label: "Debt (M-Pesa)" },
  { value: "cash_debt_payment", label: "Debt (cash)" },
] as const;

type AttendantContextValue = {
  loading: boolean;
  busy: boolean;
  error: string | null;
  clearError: () => void;
  workspace: AttendantWorkspace | null;
  stationId: string | null;
  setStationId: (id: string) => void;
  orgId: string | undefined;
  shift: AttendantWorkspace["open_shift"];
  hasOpenShift: boolean;
  refresh: () => Promise<void>;
  run: (action: () => Promise<void>) => Promise<void>;
  signOut: () => Promise<void>;
  assignedMachineIds: Set<string>;
  assignedNozzleIds: Set<string>;
  configuredNozzles: NonNullable<AttendantWorkspace["nozzles"]>;
  reconcileSummary: string | null;
  setReconcileSummary: (msg: string | null) => void;
  reconcileResult: ShiftReconcileResult | null;
  setReconcileResult: (result: ShiftReconcileResult | null) => void;
  nozzleLabel: (nozzleId: string) => string;
};

const AttendantContext = createContext<AttendantContextValue | null>(null);

export function AttendantProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<AttendantWorkspace | null>(null);
  const [stationId, setStationIdState] = useState<string | null>(null);
  const [reconcileSummary, setReconcileSummary] = useState<string | null>(null);
  const [reconcileResult, setReconcileResult] = useState<ShiftReconcileResult | null>(null);

  const shiftId = workspace?.open_shift?.id;
  useEffect(() => {
    setReconcileResult(null);
    setReconcileSummary(null);
  }, [shiftId]);

  const loadWorkspace = useCallback(async (targetStationId: string | null) => {
    setError(null);
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc("get_attendant_workspace", {
      p_station_id: targetStationId,
    });
    if (rpcError) {
      setError(rpcError.message);
      setLoading(false);
      return;
    }
    const parsed = parseWorkspace(data);
    setWorkspace(parsed);
    setStationIdState((current) => current ?? parsed.station?.id ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadWorkspace(stationId);
  }, [stationId, loadWorkspace]);

  const setStationId = useCallback((id: string) => {
    setStationIdState(id);
  }, []);

  const refresh = useCallback(async () => {
    await loadWorkspace(stationId);
  }, [loadWorkspace, stationId]);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        setBusy(false);
      }
    },
    [refresh]
  );

  const signOut = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }, [router]);

  const orgId = workspace?.employee?.organisation_id;
  const shift = workspace?.open_shift ?? null;
  const hasOpenShift = !!shift;

  const assignedMachineIds = useMemo(
    () => new Set((workspace?.machine_assignments ?? []).map((m) => m.machine_id)),
    [workspace?.machine_assignments]
  );

  const assignedNozzleIds = useMemo(
    () =>
      new Set(
        (workspace?.nozzle_assignments ?? [])
          .filter((n) => n.status === "active")
          .map((n) => n.nozzle_id)
      ),
    [workspace?.nozzle_assignments]
  );

  const configuredNozzles = useMemo(
    () => (workspace?.nozzles ?? []).filter((n) => n.fuel_product_id),
    [workspace?.nozzles]
  );

  const nozzleLabel = useCallback(
    (nozzleId: string) => {
      const nozzle = configuredNozzles.find((n) => n.id === nozzleId);
      if (!nozzle) return "Nozzle";
      const machine = workspace?.machines?.find((m) => m.id === nozzle.machine_id);
      const machinePart = machine ? `${machine.name} · ` : "";
      return `${machinePart}Nozzle ${nozzle.nozzle_number}`;
    },
    [configuredNozzles, workspace?.machines]
  );

  const value: AttendantContextValue = {
    loading,
    busy,
    error,
    clearError: () => setError(null),
    workspace,
    stationId,
    setStationId,
    orgId,
    shift,
    hasOpenShift,
    refresh,
    run,
    signOut,
    assignedMachineIds,
    assignedNozzleIds,
    configuredNozzles,
    reconcileSummary,
    setReconcileSummary,
    reconcileResult,
    setReconcileResult,
    nozzleLabel,
  };

  return <AttendantContext.Provider value={value}>{children}</AttendantContext.Provider>;
}

export function useAttendant() {
  const ctx = useContext(AttendantContext);
  if (!ctx) {
    throw new Error("useAttendant must be used within AttendantProvider");
  }
  return ctx;
}