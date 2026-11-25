import type { SupabaseClient } from "@supabase/supabase-js";
import { hasManagerWebAccess, isAttendantOnlyUser } from "@/lib/org-permissions";
import { parseWorkspace } from "@/lib/workspace";

export type MobileAppMode = "manager" | "attendant" | "unlinked";

export async function resolveMobileAppMode(supabase: SupabaseClient): Promise<MobileAppMode> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "unlinked";

  const { data: memberships, error: memberError } = await supabase
    .from("organisation_members")
    .select("organisation_id")
    .eq("user_id", user.id)
    .eq("status", "active");

  if (memberError) {
    console.warn("resolveMobileAppMode organisation_members", memberError.message);
  }

  let managerAccess = false;
  let attendantOnly = false;

  for (const row of memberships ?? []) {
    const { data: perms, error } = await supabase.rpc("get_my_org_permissions", {
      p_organisation_id: row.organisation_id,
    });
    if (error) continue;
    const list = Array.isArray(perms) ? perms : [];
    if (hasManagerWebAccess(list)) managerAccess = true;
    if (isAttendantOnlyUser(list)) attendantOnly = true;
  }

  if (managerAccess) return "manager";

  const { data: workspaceRaw } = await supabase.rpc("get_attendant_workspace");
  const workspace = parseWorkspace(workspaceRaw);
  if (workspace.linked && attendantOnly) return "attendant";

  if ((memberships?.length ?? 0) > 0) return "manager";
  return "unlinked";
}