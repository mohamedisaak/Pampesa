import { useState } from "react";
import { View } from "react-native";
import { useManager } from "@/context/manager-context";
import type { ManagerShiftRow } from "@/lib/station-ops-data";
import { ManagerInlineButton } from "@/components/manager/manager-ui";
import { ShiftDetailModal } from "@/components/manager/shift-detail-modal";
import { createClient } from "@/lib/supabase";

const REVIEWABLE_STATUSES = new Set(["submitted", "approved", "locked"]);

export function ShiftActions({ shift }: { shift: ManagerShiftRow }) {
  const { bootstrap, stationId, canReviewShifts, busy, runAction } = useManager();
  const orgId = bootstrap?.orgId;
  const [reviewOpen, setReviewOpen] = useState(false);
  if (!orgId || !canReviewShifts) return null;

  async function rpc(name: "approve_shift" | "reopen_shift" | "lock_shift") {
    if (!orgId) return;
    const supabase = createClient();
    const { error } = await supabase.rpc(name, {
      p_organisation_id: orgId,
      p_shift_id: shift.id,
    });
    if (error) throw new Error(error.message);
  }

  return (
    <View className="mt-2.5 flex-row flex-wrap gap-2">
      {REVIEWABLE_STATUSES.has(shift.status) ? (
        <ManagerInlineButton
          label={shift.status === "submitted" ? "Review" : "View"}
          tone={shift.status === "submitted" ? "brand" : "muted"}
          disabled={busy}
          onPress={() => setReviewOpen(true)}
        />
      ) : null}
      <ShiftDetailModal
        visible={reviewOpen}
        shift={shift}
        orgId={orgId}
        stationId={stationId ?? undefined}
        busy={busy}
        canApprove={canReviewShifts}
        onClose={() => setReviewOpen(false)}
        onApprove={() => runAction(() => rpc("approve_shift"))}
      />
      {shift.status === "approved" ? (
        <>
          <ManagerInlineButton
            label="Lock shift"
            disabled={busy}
            onPress={() => void runAction(() => rpc("lock_shift"))}
          />
          <ManagerInlineButton
            label="Reopen"
            tone="muted"
            disabled={busy}
            onPress={() => void runAction(() => rpc("reopen_shift"))}
          />
        </>
      ) : null}
      {shift.status === "locked" ? (
        <ManagerInlineButton
          label="Reopen"
          tone="muted"
          disabled={busy}
          onPress={() => void runAction(() => rpc("reopen_shift"))}
        />
      ) : null}
    </View>
  );
}