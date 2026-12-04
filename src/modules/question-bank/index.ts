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
 * Built (ticket 18): publishing, refused with every reason while incomplete, and the first
 * publishing telling every Student once (and emailing those who switched it on, through the
 * `new-tests-mail` job); hiding; Test Versions (a change to a taken version makes the next one;
 * `startVersion` for the Attempts module counts each Attempt, `testVersion` for Results);
 * saving content (for the entry form); copying; deleting only while untaken; the download in
 * the Standard Test Format.
 *
 * Ticket 19: `publishedTest`, the Test a Student may start, as its start page shows it.
 * Ticket 24: `publishedTests`, every published Test as the Tests page lists it, first published
 * first.
 *
 * Ticket 25: `versionFile`, the kept file a version's Listening recording names (for the
 * Attempts module to sign a short-lived address), and `unstartVersion`, uncounting the start of
 * an Attempt cancelled because its recording could not be played.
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
export { copyTest, deleteTest } from "./copies";
export type { CopyResult, DeleteResult } from "./copies";
export type { ChangeInput } from "./changes";
export { exportTest } from "./export";
export { hideTest, publishTest } from "./states";
export type { HideResult, PublishResult } from "./states";
export {
  publishedTest,
  saveTestContent,
  startVersion,
  testVersion,
  unstartVersion,
  versionFile,
} from "./versions";
export type { HeldVersion, SaveContentInput, SaveContentResult, StartedVersion } from "./versions";
export { publishedTests } from "./published";
export type { ListedTest } from "./published";
export { NEW_TESTS_MAIL, newTestsMailJob } from "./announce";
export type { NewTestsMailDeps, NewTestsMailRequest } from "./announce";
