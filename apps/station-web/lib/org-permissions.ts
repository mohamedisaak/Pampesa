import type { SupabaseClient } from "@supabase/supabase-js";

export type OrgPermissions = string[];

export async function fetchOrgPermissions(
  supabase: SupabaseClient,
  orgId: string
): Promise<OrgPermissions> {
  const { data, error } = await supabase.rpc("get_my_org_permissions", {
    p_organisation_id: orgId,
  });
  if (error) {
    console.error("get_my_org_permissions", error.message);
    return [];
  }
  return Array.isArray(data) ? data : [];
}

export function canEnterShiftData(permissions: OrgPermissions): boolean {
  return permissions.includes("shifts.start") && !permissions.includes("shifts.approve");
}

export function canReviewShifts(permissions: OrgPermissions): boolean {
  return permissions.includes("shifts.approve");
}

/** Pump attendants should use the mobile app, not station-web operations. */
export function isAttendantOnlyWebUser(permissions: OrgPermissions): boolean {
  return (
    permissions.includes("shifts.start") &&
    !permissions.includes("shifts.approve") &&
    !permissions.includes("organisation.manage")
  );
}