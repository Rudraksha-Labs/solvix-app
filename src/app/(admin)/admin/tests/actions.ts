"use server";

import { revalidatePath } from "next/cache";

import { getDatabase } from "@/lib/db";
import { testIdForm } from "@/lib/forms/question-bank";
import { fileStorage } from "@/modules/files";
import {
  checkTestRecordings,
  copyTest,
  deleteTest,
  hideTest,
  publishTest,
  videoCheck,
  type RecordingState,
} from "@/modules/question-bank";

import { defineAdminAction } from "../../../_server/admin";
import { queueNewTestsMail } from "../../../_server/question-bank";

/**
 * The Question Bank's actions (stories 226, 227, 229 and 231). Each is an admin action (same
 * origin, strict schema, the admin guard), asks the Question Bank module, which checks again and
 * writes the Admin action record, and logs its outcome with the correlation id and the Test's id
 * only, never its content.
 */

const LIST = "/admin/tests";

function refresh(ok: boolean, testId: string): void {
  if (!ok) return;
  revalidatePath(LIST);
  revalidatePath(`${LIST}/${testId}`);
}

export const publishTestAction = defineAdminAction(
  testIdForm,
  async ({ testId }, { admin, correlationId, logger }) => {
    const result = await publishTest(getDatabase(), { adminId: admin.id, testId, at: new Date() });
    if (result.ok && result.announced) await queueNewTestsMail(correlationId);
    logger.info("test published", { testId, outcome: result.ok ? "published" : result.reason });
    refresh(result.ok, testId);
    return result;
  },
);

export const hideTestAction = defineAdminAction(
  testIdForm,
  async ({ testId }, { admin, logger }) => {
    const result = await hideTest(getDatabase(), { adminId: admin.id, testId, at: new Date() });
    logger.info("test hidden", { testId, outcome: result.ok ? "hidden" : result.reason });
    refresh(result.ok, testId);
    return result;
  },
);

export const copyTestAction = defineAdminAction(
  testIdForm,
  async ({ testId }, { admin, logger }) => {
    const result = await copyTest(getDatabase(), { adminId: admin.id, testId, at: new Date() });
    logger.info("test copied", { testId, outcome: result.ok ? "copied" : result.reason });
    refresh(result.ok, testId);
    return result;
  },
);

export const deleteTestAction = defineAdminAction(
  testIdForm,
  async ({ testId }, { admin, logger }) => {
    const input = { adminId: admin.id, testId, at: new Date() };
    const result = await deleteTest(getDatabase(), fileStorage(), input);
    logger.info("test deleted", { testId, outcome: result.ok ? "deleted" : result.reason });
    refresh(result.ok, testId);
    return result;
  },
);

export type CheckRecordingsResult =
  | {
      readonly ok: true;
      readonly plays: number;
      readonly broken: number;
      /** Videos YouTube could not be asked about. */
      readonly unchecked: number;
    }
  | { readonly ok: false; readonly reason: "not_found" };

const count = (states: readonly RecordingState[], state: RecordingState): number =>
  states.filter((item) => item === state).length;

/**
 * "Check the recordings again" (ticket 26, story 220): each YouTube video asked of YouTube and
 * each audio file looked for in the store, now. The log holds the Test's id and the counts only.
 */
export const checkRecordingsAction = defineAdminAction(
  testIdForm,
  async ({ testId }, { logger }): Promise<CheckRecordingsResult> => {
    const deps = { db: getDatabase(), storage: fileStorage(), checkVideo: videoCheck() };
    const parts = await checkTestRecordings({ ...deps, at: new Date() }, testId);
    if (parts === null) return { ok: false, reason: "not_found" };
    const states = parts.map((part) => part.state);
    const result = {
      ok: true,
      plays: count(states, "plays"),
      broken: count(states, "broken"),
      unchecked: count(states, "unchecked"),
    } as const;
    logger.info("recordings checked", { testId, ...result });
    refresh(true, testId);
    return result;
  },
);
