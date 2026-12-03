"use server";

import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { recordTrialEndSeen } from "@/modules/premium";

import { defineStudentAction } from "../../_server/student";

/**
 * The line saying a Trial ended is shown once (story 29; design system 10.22): once the page has
 * shown it, it records it seen for the Student asking. No id is sent: it is always their own.
 */
export const trialEndSeen = defineStudentAction(
  z.strictObject({}),
  { seen: false },
  async (_input, { student, logger }) => {
    const seen = await recordTrialEndSeen(getDatabase(), student.id, new Date());
    logger.info("trial end seen", { seen });
    return { seen };
  },
);
