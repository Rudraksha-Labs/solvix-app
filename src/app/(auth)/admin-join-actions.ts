"use server";

import { redirect } from "next/navigation";

import { defineFormAction } from "@/lib/entry/server";
import { joinAdminForm } from "@/lib/forms/admins";

import { accounts, browserContext } from "../_server/accounts";
import { asProblem } from "./problem";

/**
 * Join as an Admin with the invite's code (story 176): the invited person chooses their own name
 * and password, is logged in and lands on the admin Overview. Slowed down like every code; logs
 * the outcome, never the email, name, password or code.
 */
export const joinAsAdmin = defineFormAction(
  joinAdminForm,
  async (input, { correlationId, logger }) => {
    const result = await accounts().joinAsAdmin(input, await browserContext(correlationId));
    if (!result.ok) {
      logger.info("admin join refused", { reason: result.reason });
      return asProblem(result);
    }
    logger.info("joined as an Admin");
    redirect("/admin");
  },
);
