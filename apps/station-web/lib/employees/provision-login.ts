import { emailSchema, passwordSchema } from "@pampesa/validation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

const inputSchema = z.object({
  orgId: z.string().uuid(),
  employeeId: z.string().uuid(),
  email: emailSchema,
  password: passwordSchema,
  fullName: z.string().trim().min(1).optional(),
  existingUserId: z.string().uuid().optional().nullable(),
});

export const provisionLoginInputSchema = inputSchema;
export type ProvisionLoginInput = z.infer<typeof inputSchema>;

export type ProvisionLoginResult = {
  email: string;
  userId: string;
  created: boolean;
};

export async function provisionEmployeeLogin(raw: ProvisionLoginInput): Promise<ProvisionLoginResult> {
  const input = inputSchema.parse(raw);
  const email = input.email.trim().toLowerCase();
  const admin = createAdminClient();

  let userId: string | null = null;
  let created = false;

  const existingUserId = input.existingUserId ?? null;

  if (existingUserId) {
    userId = existingUserId;
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, {
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: input.fullName ? { full_name: input.fullName } : undefined,
    });
    if (updateError) {
      throw new Error(updateError.message);
    }
  } else {
    const { data: createdUser, error: createError } = await admin.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: input.fullName ? { full_name: input.fullName } : undefined,
    });

    if (createError) {
      const normalized = createError.message.toLowerCase();
      if (normalized.includes("already") || normalized.includes("registered")) {
        const { data: profile } = await admin
          .from("profiles")
          .select("id, email")
          .ilike("email", email)
          .maybeSingle();
        if (!profile?.id) {
          throw new Error(
            "That email already has an account but could not be matched. Use a different email or contact support."
          );
        }
        userId = profile.id;
        const { error: updateError } = await admin.auth.admin.updateUserById(userId, {
          password: input.password,
          email_confirm: true,
        });
        if (updateError) {
          throw new Error(updateError.message);
        }
      } else {
        throw new Error(createError.message);
      }
    } else if (createdUser.user) {
      userId = createdUser.user.id;
      created = true;
    }
  }

  if (!userId) {
    throw new Error("Could not create or update login");
  }

  const { error: attachError } = await admin.rpc("attach_employee_auth_account", {
    p_organisation_id: input.orgId,
    p_employee_id: input.employeeId,
    p_user_id: userId,
    p_email: email,
  });

  if (attachError) {
    throw new Error(attachError.message);
  }

  return { email, userId, created };
}