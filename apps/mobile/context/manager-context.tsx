import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { loadManagerBootstrap, type ManagerBootstrap, type ManagerStation } from "@/lib/manager-bootstrap";
import { loadManagerStationOps, type ManagerStationOps } from "@/lib/station-ops-data";
import { createClient } from "@/lib/supabase";
import { stationWebBaseUrl } from "@/lib/station-web";

type ManagerContextValue = {
  loading: boolean;
  refreshing: boolean;
  busy: boolean;
  error: string | null;
  actionError: string | null;
  clearActionError: () => void;
  bootstrap: ManagerBootstrap | null;
  stationId: string | null;
  setStationId: (id: string) => void;
  ops: ManagerStationOps | null;
  canReviewShifts: boolean;
  refresh: () => Promise<void>;
  runAction: (action: () => Promise<void>) => Promise<void>;
  signOut: () => Promise<void>;
  webDashboardAvailable: boolean;
};

const ManagerContext = createContext<ManagerContextValue | null>(null);

export function ManagerProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<ManagerBootstrap | null>(null);
  const [stationId, setStationIdState] = useState<string | null>(null);
  const [ops, setOps] = useState<ManagerStationOps | null>(null);
  const [canReviewShifts, setCanReviewShifts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const setStationId = useCallback((id: string) => {
    setStationIdState(id);
  }, []);

  const load = useCallback(async (opts?: { soft?: boolean }) => {
    if (!opts?.soft) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const supabase = createClient();
      let boot = bootstrap;
      if (!boot) {
        boot = await loadManagerBootstrap(supabase);
        setBootstrap(boot);
      }
      if (!boot) {
        setError("No organisation found for this account.");
        setOps(null);
        return;
      }

      const targetStation =
        stationId ??
        boot.stations[0]?.id ??
        null;
      if (!targetStation) {
        setError("No stations yet. Add one in the web dashboard.");
        setOps(null);
        return;
      }
      setStationIdState(targetStation);

      const { data: perms } = await supabase.rpc("get_my_org_permissions", {
        p_organisation_id: boot.orgId,
      });
      setCanReviewShifts(Array.isArray(perms) && perms.includes("shifts.approve"));

      const data = await loadManagerStationOps(supabase, boot.orgId, targetStation);
      setOps(data);
      if (!data) setError("Could not load station data.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [bootstrap, stationId]);

  useEffect(() => {
    void load();
  }, [stationId]); // eslint-disable-line react-hooks/exhaustive-deps -- initial + station change

  const runAction = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      setActionError(null);
      try {
        await action();
        await load({ soft: true });
      } catch (e) {
        setActionError(e instanceof Error ? e.message : "Action failed");
      } finally {
        setBusy(false);
      }
    },
    [load]
  );

  const clearActionError = useCallback(() => setActionError(null), []);

  const signOut = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }, [router]);

  const value = useMemo(
    () => ({
      loading,
      refreshing,
      busy,
      error,
      actionError,
      clearActionError,
      bootstrap,
      stationId,
      setStationId,
      ops,
      canReviewShifts,
      refresh: () => load({ soft: true }),
      runAction,
      signOut,
      webDashboardAvailable: Boolean(stationWebBaseUrl()),
    }),
    [
      loading,
      refreshing,
      busy,
      error,
      actionError,
      clearActionError,
      bootstrap,
      stationId,
      setStationId,
      ops,
      canReviewShifts,
      load,
      runAction,
      signOut,
    ]
  );

  return <ManagerContext.Provider value={value}>{children}</ManagerContext.Provider>;
}

export function useManager() {
  const ctx = useContext(ManagerContext);
  if (!ctx) throw new Error("useManager requires ManagerProvider");
  return ctx;
}

export function ManagerStationPicker() {
  const { bootstrap, stationId, setStationId } = useManager();
  if (!bootstrap || bootstrap.stations.length <= 1) return null;

  return (
    <StationChips
      stations={bootstrap.stations}
      selectedId={stationId}
      onSelect={setStationId}
    />
  );
}

function StationChips({
  stations,
  selectedId,
  onSelect,
}: {
  stations: ManagerStation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Station</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {stations.map((s) => {
          const selected = s.id === selectedId;
          return (
            <Pressable
              key={s.id}
              onPress={() => onSelect(s.id)}
              className={`rounded-full border px-4 py-2.5 ${
                selected ? "border-brand bg-white" : "border-transparent bg-white/90"
              }`}
              style={
                selected
                  ? {
                      elevation: 2,
                      shadowColor: "#0B5FFF",
                      shadowOpacity: 0.15,
                      shadowRadius: 6,
                      shadowOffset: { width: 0, height: 2 },
                    }
                  : undefined
              }
            >
              <Text className={`text-sm ${selected ? "font-bold text-brand" : "font-medium text-slate-600"}`}>
                {s.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}