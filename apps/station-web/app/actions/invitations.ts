"use server";

import { createClient } from "@/lib/supabase/server";

export async function inviteOrganisationMember(orgId: string, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) {
    return { error: "Email is required" };
  }

  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("create_organisation_invitation", {
    p_organisation_id: orgId,
    p_email: email,
    p_role_code: "member",
  });

  if (error) {
    return { error: error.message };
  }

  const base =
    process.env.NEXT_PUBLIC_STATION_WEB_URL?.trim().replace(/\/$/, "") ?? "http://localhost:3000";
  return { inviteUrl: `${base}/invite/${token}` };
}