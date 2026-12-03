import type { Env } from "@/lib/env";
import { errorFields } from "@/lib/logger";
import { createFirstAdmin, type FirstAdminDeps, type FirstAdminOutcome } from "@/modules/accounts";

type FirstAdminValues = Partial<
  Pick<Env, "FIRST_ADMIN_NAME" | "FIRST_ADMIN_EMAIL" | "FIRST_ADMIN_PASSWORD">
>;

/**
 * The migrate step's last part (story 173; TRD, Deployment): create the first Admin from the
 * deploy values when no account has that email. It never throws, so it never stops a deploy;
 * a problem is logged without the values.
 */
export async function firstAdminStep(
  deps: FirstAdminDeps,
  env: FirstAdminValues,
): Promise<FirstAdminOutcome | "failed"> {
  try {
    return await createFirstAdmin(deps, {
      name: env.FIRST_ADMIN_NAME,
      email: env.FIRST_ADMIN_EMAIL,
      password: env.FIRST_ADMIN_PASSWORD,
    });
  } catch (error) {
    deps.logger.error("first Admin failed", errorFields(error));
    return "failed";
  }
}
