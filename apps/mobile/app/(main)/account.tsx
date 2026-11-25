import { Text, View } from "react-native";
import { useAttendant } from "@/context/attendant-context";
import { SignOutCard } from "@/components/sign-out-button";
import { AppScreen, Card, SectionTitle } from "@/components/ui/mobile-ui";

export default function AccountScreen() {
  const { workspace, signOut, shift, loading } = useAttendant();

  return (
    <AppScreen>
      <Card>
        <SectionTitle title="Account" subtitle="Your attendant login and station" />
        {loading ? (
          <Text className="text-sm text-slate-500">Loading…</Text>
        ) : workspace?.employee ? (
          <>
            <InfoRow label="Name" value={workspace.employee.full_name} />
            <InfoRow label="Employee no." value={workspace.employee.employee_number} />
            {workspace.station ? (
              <InfoRow
                label="Station"
                value={`${workspace.station.name} (${workspace.station.station_code})`}
              />
            ) : null}
            <InfoRow label="Shift" value={shift ? `${shift.shift_number} · ${shift.status}` : "No open shift"} />
          </>
        ) : (
          <Text className="text-sm leading-6 text-slate-600">
            {workspace?.message ??
              "This login is not linked to an employee record. Ask your manager to set up mobile access."}
          </Text>
        )}
      </Card>
      <SignOutCard onPress={() => void signOut()} />
    </AppScreen>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="mb-2 border-b border-slate-100 pb-2 last:mb-0 last:border-b-0 last:pb-0">
      <Text className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</Text>
      <Text className="mt-0.5 text-sm font-medium text-slate-900">{value}</Text>
    </View>
  );
}