"use server";

import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { recordBannerSeen } from "@/modules/premium";

import { defineStudentAction } from "../../_server/student";

/**
 * The banner of a decided Premium Request is shown once (story 51; spec, Notifications): once a
 * page has shown it, it records it seen for the Student asking, and only for their own request.
 */
export const requestBannerSeen = defineStudentAction(
  z.strictObject({ requestId: z.uuid() }),
  { seen: false },
  async ({ requestId }, { student, logger }) => {
    const seen = await recordBannerSeen(getDatabase(), {
      studentId: student.id,
      requestId,
      at: new Date(),
    });
    logger.info("premium request banner seen", { seen });
    return { seen };
  },
);
