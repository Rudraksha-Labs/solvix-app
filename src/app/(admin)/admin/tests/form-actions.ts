"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDatabase } from "@/lib/db";
import { checkLinkForm, newTestForm, saveWorkForm } from "@/lib/forms/question-bank";
import {
  checkOneVideo,
  createTest,
  saveTestWork,
  testWorkFor,
  videoCheck,
  type SaveWorkResult,
  type VideoFacts,
} from "@/modules/question-bank";

import { defineAdminAction } from "../../../_server/admin";

/**
 * The entry form's actions (ticket 29; stories 215 to 225). Each is an admin action (same origin,
 * strict schema, the admin guard) and asks the Question Bank module, which checks again. The log
 * holds the Test's id and what happened, never what was typed.
 */

/** "Open the form": a new Draft of the chosen Module and Test Kind, then its form (story 215). */
export const createTestAction = defineAdminAction(
  newTestForm,
  async ({ module, kind }, { admin, logger }): Promise<never> => {
    const testId = await createTest(getDatabase(), {
      adminId: admin.id,
      module,
      kind,
      at: new Date(),
    });
    logger.info("test made by hand", { testId, module, kind });
    revalidatePath("/admin/tests");
    redirect(`/admin/tests/${testId}/edit`);
  },
);

/**
 * Saving the form as the Admin works (story 223): kept as a Draft even unfinished, and the Test's
 * content once the format accepts it. Answers what is still missing.
 */
export const saveTestWorkAction = defineAdminAction(
  saveWorkForm,
  async ({ testId, work }, { admin, logger }): Promise<SaveWorkResult> => {
    const saved = await saveTestWork(getDatabase(), {
      adminId: admin.id,
      testId,
      work,
      at: new Date(),
    });
    logger.info("test form saved", {
      testId,
      outcome: saved.ok ? "saved" : saved.reason,
      ...(saved.ok ? { version: saved.version, problems: saved.problems.length } : {}),
    });
    return saved;
  },
);

export type CheckLinkResult =
  | { readonly ok: true; readonly facts: VideoFacts }
  | { readonly ok: false; readonly reason: "not_found" };

/** "Check the link" (story 220): asks YouTube about the video now and keeps a clear answer. */
export const checkLinkAction = defineAdminAction(
  checkLinkForm,
  async ({ testId, videoId }, { logger }): Promise<CheckLinkResult> => {
    const db = getDatabase();
    if ((await testWorkFor(db, testId)) === null) return { ok: false, reason: "not_found" };
    const facts = await checkOneVideo({ db, checkVideo: videoCheck(), at: new Date() }, videoId);
    logger.info("youtube link checked", { testId, state: facts.state });
    return { ok: true, facts };
  },
);
