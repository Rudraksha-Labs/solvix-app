"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { markAllInput, openNotificationInput } from "@/lib/forms/notifications";
import { markAllRead, markRead } from "@/modules/notifications";

import { defineStudentAction } from "../../_server/student";

/**
 * The Notifications actions (story 49). Each is a Student action (same origin, a strict schema,
 * a logged-in Student) and reaches only the Student's own notifications: another Student's
 * answers "not found". The frame is drawn again so the bell's count drops at once. The log line
 * says what happened, never what a notification says.
 */

export const openNotification = defineStudentAction(
  openNotificationInput,
  { found: false },
  async ({ id }, { student, logger }) => {
    const found = await markRead(getDatabase(), student.id, id);
    logger.info("notification opened", { found });
    if (found) revalidatePath("/", "layout");
    return { found };
  },
);

export const markAllNotificationsRead = defineStudentAction(
  markAllInput,
  { marked: 0 },
  async (_input, { student, logger }) => {
    const marked = await markAllRead(getDatabase(), student.id);
    logger.info("notifications marked read", { marked });
    revalidatePath("/", "layout");
    return { marked };
  },
);
