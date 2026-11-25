import { NextResponse } from "next/server";
import { fetchOrgPermissions } from "@/lib/org-permissions";
import { provisionEmployeeLogin } from "@/lib/employees/provision-login";
import { createClient } from "@/lib/supabase/server";

type RouteContext = { params: Promise<{ orgId: string; employeeId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { orgId, employeeId } = await context.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const permissions = await fetchOrgPermissions(supabase, orgId);
  if (!permissions.includes("employees.update") && !permissions.includes("organisation.manage")) {
    return NextResponse.json({ error: "Not authorised to manage employees" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const email = typeof record.email === "string" ? record.email : "";
  const password = typeof record.password === "string" ? record.password : "";
  const fullName = typeof record.fullName === "string" ? record.fullName : undefined;

  const { data: employee, error: employeeError } = await supabase
    .from("employees")
    .select("id, full_name, user_id")
    .eq("id", employeeId)
    .eq("organisation_id", orgId)
    .maybeSingle();

  if (employeeError || !employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  try {
    const result = await provisionEmployeeLogin({
      orgId,
      employeeId,
      email,
      password,
      fullName: fullName ?? employee.full_name,
      existingUserId: employee.user_id,
    });
    return NextResponse.json({
      ok: true,
      email: result.email,
      created: result.created,
      message:
        "Mobile login is ready. Share the email and password with the attendant (use the Pampesa mobile app to sign in).",
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to provision login";
  if (message.includes("SUPABASE_SERVICE_ROLE_KEY")) {
      return NextResponse.json(
        {
          error:
            "Server is missing SUPABASE_SERVICE_ROLE_KEY. Add it to station-web .env.local from Supabase → Project Settings → API.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}