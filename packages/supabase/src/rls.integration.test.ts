import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "./database";

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey =
  process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const enabled = Boolean(url && anonKey && serviceKey);

function randomEmail(prefix: string) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}@pampesa-test.local`;
}

describe.skipIf(!enabled)("RLS tenant isolation", () => {
  it("organisation B user cannot read organisation A", async () => {
    const admin = createClient<Database>(url!, serviceKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const password = "TestPass123!";
    const emailA = randomEmail("orga");
    const emailB = randomEmail("orgb");

    const { data: userA, error: createAError } = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    expect(createAError).toBeNull();
    expect(userA.user).toBeTruthy();

    const { data: userB, error: createBError } = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    expect(createBError).toBeNull();

    const clientA = createClient<Database>(url!, anonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await clientA.auth.signInWithPassword({ email: emailA, password });
    const { data: orgId, error: orgError } = await clientA.rpc(
      "create_organisation",
      {
        p_name: `Test Org A ${crypto.randomUUID().slice(0, 6)}`,
      } satisfies Database["public"]["Functions"]["create_organisation"]["Args"]
    );
    expect(orgError).toBeNull();
    expect(orgId).toBeTruthy();

    const clientB = createClient<Database>(url!, anonKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await clientB.auth.signInWithPassword({ email: emailB, password });

    const { data: leaked, error: leakError } = await clientB
      .from("organisations")
      .select("id")
      .eq("id", orgId!)
      .maybeSingle();

    expect(leakError).toBeNull();
    expect(leaked).toBeNull();

    if (userA.user?.id) {
      await admin.auth.admin.deleteUser(userA.user.id);
    }
    if (userB.user?.id) {
      await admin.auth.admin.deleteUser(userB.user.id);
    }
  });
});