"use server";

import { revalidatePath } from "next/cache";

import { csvFileName, toCsv } from "@/lib/csv";
import { getDatabase } from "@/lib/db";
import {
  addConsultancyForm,
  codeSwitchForm,
  consultancyIdForm,
  editConsultancyForm,
} from "@/lib/forms/consultancies";
import {
  addConsultancy,
  consultancyDetail,
  editConsultancy,
  switchPartnerCode,
} from "@/modules/consultancies";

import { defineAdminAction } from "../../../_server/admin";
import { consultancyStudents } from "./_parts/students";
import { studentsCsv, type CsvResult } from "./_parts/words";

/**
 * The Consultancies pages' actions (ticket 13; stories 193 to 198). Each is an admin action
 * (same origin, strict schema, the admin guard) and asks the Consultancies module, which checks
 * again and writes the Admin action record. The log line says the outcome, never a code, a
 * name or a Student's email.
 */

const PAGE = "/admin/consultancies";

function done(ok: boolean, id?: string): void {
  if (!ok) return;
  revalidatePath(PAGE);
  if (id !== undefined) revalidatePath(`${PAGE}/${id}`);
}

export const addConsultancyAction = defineAdminAction(
  addConsultancyForm,
  async (input, { admin, logger }) => {
    const result = await addConsultancy(getDatabase(), admin.id, input);
    logger.info("consultancy added", { outcome: result.ok ? "added" : result.reason });
    done(result.ok);
    return result;
  },
);

export const editConsultancyAction = defineAdminAction(
  editConsultancyForm,
  async (input, { admin, logger }) => {
    const result = await editConsultancy(getDatabase(), admin.id, input);
    logger.info("consultancy edited", { outcome: result.ok ? "saved" : result.reason });
    done(result.ok, input.consultancyId);
    return result;
  },
);

export const switchCodeAction = defineAdminAction(
  codeSwitchForm,
  async (input, { admin, logger }) => {
    const result = await switchPartnerCode(getDatabase(), admin.id, input);
    logger.info("partner code switched", { outcome: result.ok ? input.active : result.reason });
    done(result.ok, input.consultancyId);
    return result;
  },
);

/** A Consultancy's Students as a CSV file whose fields cannot be read as formulas (story 197). */
export const studentsCsvAction = defineAdminAction(
  consultancyIdForm,
  async ({ consultancyId }, { logger }): Promise<CsvResult> => {
    const db = getDatabase();
    const detail = await consultancyDetail(db, consultancyId);
    if (detail === null) return { ok: false, reason: "not-found" };
    const rows = await consultancyStudents(db, consultancyId);
    logger.info("consultancy students downloaded", { count: rows.length });
    return {
      ok: true,
      fileName: csvFileName(detail.partnerCode, "students"),
      csv: toCsv(studentsCsv(rows, detail.partnerCode)),
      count: rows.length,
    };
  },
);
