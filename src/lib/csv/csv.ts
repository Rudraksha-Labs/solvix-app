/**
 * CSV files an Admin downloads (story 197): every field quoted, quotes doubled, and a field that
 * a spreadsheet would read as a formula (starting with =, +, -, @, a tab or a carriage return)
 * begun with an apostrophe, so it is shown as text and never run (CSV injection). The file starts
 * with a byte-order mark so that spreadsheets read it as UTF-8.
 */

const FORMULA_START = /^[=+\-@\t\r]/;
const BOM = "﻿";

function field(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toCsv(rows: readonly (readonly string[])[]): string {
  return BOM + rows.map((row) => `${row.map(field).join(",")}\r\n`).join("");
}

/** A file name from a code and what the file holds: "himal26-students.csv". */
export function csvFileName(code: string, what: string): string {
  const base = code.toLowerCase().replace(/[^a-z0-9-]/g, "");
  return `${base}-${what}.csv`;
}
