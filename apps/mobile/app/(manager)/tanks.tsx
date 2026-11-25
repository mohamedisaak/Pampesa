import { Text, View } from "react-native";
import { ManagerScreen, OpsCard, OpsRow } from "@/components/manager/manager-screen";
import { TankLevelGrid } from "@/components/manager/tank-level-gauge";
import { OpsEmptyState, OpsSectionTitle } from "@/components/manager/manager-ui";
import { useManager } from "@/context/manager-context";

export default function ManagerTanksScreen() {
  const { ops } = useManager();
  const tanks = ops?.tanks ?? [];
  const machines = ops?.machines ?? [];

  return (
    <ManagerScreen title="Tanks & machines" subtitle="Tank stock levels and pump meters">
      <OpsCard>
        <OpsSectionTitle>Tanks</OpsSectionTitle>
        {tanks.length === 0 ? (
          <OpsEmptyState icon="water-outline" title="No tanks" hint="Configure tanks in the web dashboard once." />
        ) : (
          <TankLevelGrid tanks={tanks} />
        )}
      </OpsCard>

      <OpsCard>
        <OpsSectionTitle>Machines</OpsSectionTitle>
        {machines.length === 0 ? (
          <OpsEmptyState icon="speedometer-outline" title="No machines" />
        ) : (
          machines.map((m) => (
            <View key={m.id} className="mb-3 border-b border-slate-100 pb-3 last:mb-0 last:border-b-0 last:pb-0">
              <Text className="text-sm font-bold text-slate-900">{m.name}</Text>
              {m.nozzles.length === 0 ? (
                <Text className="text-xs text-slate-500">No nozzles</Text>
              ) : (
                m.nozzles.map((n) => (
                  <OpsRow key={n.id} label={n.label} value={n.reading != null ? String(n.reading) : "—"} hint="Meter reading" />
                ))
              )}
            </View>
          ))
        )}
      </OpsCard>
    </ManagerScreen>
  );
}