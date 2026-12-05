"use server";

import { csvFileName, toCsv } from "@/lib/csv";
import { getDatabase } from "@/lib/db";
import { studentsCsvForm } from "@/lib/forms/students";

import { defineAdminAction } from "../../../_server/admin";
import { studentsForCsv } from "./_parts/list";
import { studentsCsvRows } from "./_parts/list-words";

/**
 * The Students list as a CSV file (ticket 40; story 192): every Student the search and filters
 * keep, with fields a spreadsheet cannot read as formulas, made on the server for an Admin and
 * never put on a link. The log says how many rows, never a name or an email.
 */

export type StudentsCsv = {
  readonly ok: true;
  readonly fileName: string;
  readonly csv: string;
  readonly count: number;
};

export const studentsCsvAction = defineAdminAction(
  studentsCsvForm,
  async (filters, { logger }): Promise<StudentsCsv> => {
    const now = new Date();
    const rows = await studentsForCsv(
      getDatabase(),
      {
        q: filters.q ?? "",
        tier: filters.tier ?? "all",
        consultancy: filters.consultancy ?? "all",
      },
      now,
    );
    logger.info("students downloaded", { count: rows.length });
    return {
      ok: true,
      fileName: csvFileName("solvix", "students"),
      csv: toCsv(studentsCsvRows(rows, now)),
      count: rows.length,
    };
  },
);
