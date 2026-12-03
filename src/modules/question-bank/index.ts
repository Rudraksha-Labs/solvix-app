/**
 * The Question Bank module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: The Standard Test Format, folder and .zip import with its safety rules, form
 * saves, publishing rules, Test Versions, media, export (ADR 0009).
 *
 * Interface, in words: Import (one Test or many, each reported); save a Draft; add a missing
 * file; can it be published; publish, hide, delete, copy, export; the Test as a Student may see
 * it.
 *
 * Built (ticket 17): importing a zip of one Test folder or many (`importTests`), never trusted,
 * each Test reported and kept as a Draft with its media in private storage, every import
 * recorded; the Admin's list with its filters, one Test with why it cannot be published yet,
 * and adding a missing file. The format itself is `@/lib/test-format`, shared with the browser.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { importTests } from "./import";
export type { ImportInput } from "./import";
export type { ImportedTest, ImportOutcome, ImportReport } from "./report";
export { addMissingFile } from "./media";
export type { AddFileInput, AddFileResult } from "./media";
export {
  bankCounts,
  bankFilterSchema,
  listTests,
  recentImports,
  testForAdmin,
  TEST_STATES,
} from "./reads";
export type {
  AdminTest,
  BankFilter,
  BankRow,
  ImportRecord,
  TestFileState,
  TestState,
} from "./reads";
export { EXAMPLE_FOLDERS, formatDownload, WHOLE_KIT } from "./kit";
export type { FormatDownload } from "./kit";
