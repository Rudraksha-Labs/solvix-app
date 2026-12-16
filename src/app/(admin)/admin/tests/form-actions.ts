"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDatabase } from "@/lib/db";
import {
  checkLinkForm,
  chooseKindForm,
  newTestForm,
  saveWorkForm,
  timesForm,
} from "@/lib/forms/question-bank";
import {
  changeListeningTimes,
  checkOneVideo,
  chooseListeningKind,
  createTest,
  saveTestWork,
  testWorkFor,
  videoCheck,
  type KindChoiceResult,
  type SaveContentResult,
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
      kind: kind ?? "express",
      at: new Date(),
    });
    logger.info("test made by hand", { testId, module, kind: kind ?? "open" });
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

/**
 * Choosing at the end of a Listening Test's form (decision 204): one Module Mock, or Express
 * Mocks, one Draft for each part.
 */
export const chooseKindAction = defineAdminAction(
  chooseKindForm,
  async ({ testId, kind }, { admin, logger }): Promise<KindChoiceResult> => {
    const db = getDatabase();
    const chosen = await chooseListeningKind(db, {
      adminId: admin.id,
      testId,
      kind,
      at: new Date(),
    });
    logger.info("listening test kind chosen", {
      testId,
      kind,
      outcome: chosen.ok ? "made" : chosen.reason,
      ...(chosen.ok ? { tests: chosen.testIds.length } : {}),
    });
    if (chosen.ok) revalidatePath("/admin/tests");
    return chosen;
  },
);

/**
 * Each part's times of a Listening Test the form cannot hold (spec story 29): checked as the
 * format checks them, then kept by the version rule.
 */
export const changeTimesAction = defineAdminAction(
  timesForm,
  async ({ testId, times }, { admin, logger }): Promise<SaveContentResult> => {
    const changed = await changeListeningTimes(getDatabase(), {
      adminId: admin.id,
      testId,
      times,
      at: new Date(),
    });
    logger.info("listening times changed", {
      testId,
      outcome: changed.ok ? "saved" : changed.reason,
    });
    if (changed.ok) revalidatePath(`/admin/tests/${testId}`);
    return changed;
  },
);
