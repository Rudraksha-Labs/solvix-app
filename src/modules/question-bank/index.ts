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
 * Ticket 26: Listening recordings. Each YouTube video a Test names is checked when it is
 * imported (`videoCheck`, the port to YouTube) and when an Admin asks (`checkTestRecordings`);
 * each part's recording and whether it plays is on `testForAdmin` and the list's `recording`;
 * publishing needs every recording to play; a Student never starts a version whose recording was
 * found broken; `recordingAddresses` lets an Admin play each; the daily `recording-checks` job
 * checks every published Listening Test and emails the Admins about any that cannot be played.
 *
 * Ticket 28: Writing Tests. Import keeps each task's picture privately and links it by name (a
 * Test naming a picture not uploaded stays a Draft listing it); a Writing Module Test publishes
 * only with Task 1 then Task 2, each with its minimum and Model Answer; `pictureAddresses` gives
 * an Admin each picture of the newest version by a short-lived address.
 *
 * Ticket 29: a Test built by hand. `createTest` starts one from its Module and Test Kind;
 * `saveTestWork` keeps the form's work as a Draft even unfinished, and writes it as the newest
 * version's content whenever the format accepts it (ADR 0009), following the version rule;
 * `testWorkFor` opens a Test in the form (an imported one too, when the form can hold it
 * unchanged); `addWorkFile` keeps a picture or recording uploaded from the form and
 * `workAddresses` lets the Admin see or play each; `checkOneVideo` is "Check the link".
 * Publishing and the list say the problems of unfinished work.
 *
 * Ticket 43: `unplayableTests`, the published Listening Tests the last checks found cannot be
 * played, for the admin Overview; `bankCounts` gives its published figure.
 *
 * Work of 8 December 2026 (decision 184): `noteTestOpened` keeps a Student's first opening of a
 * Test's start page and `openedTests` reads them, so a Test is "New" only until opened.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { importTests } from "./import";
export type { ImportInput } from "./import";
export type { ImportedTest, ImportOutcome, ImportReport } from "./report";
export { addMissingFile } from "./media";
export type { AddFileInput, AddFileResult } from "./media";
export { BANK_PAGE_SIZE, bankPage } from "./bank-page";
export type { BankPage } from "./bank-page";
export { bankCounts, bankFilterSchema, listTests, TEST_STATES } from "./reads";
export type { BankFilter, BankRow, TestFileState, TestState } from "./reads";
export { testForAdmin } from "./admin-test";
export type { AdminTest } from "./admin-test";
export { recentImports } from "./imports-list";
export type { ImportRecord } from "./imports-list";
export { EXAMPLE_FOLDERS, formatDownload, WHOLE_KIT } from "./kit";
export type { FormatDownload } from "./kit";
export { copyTest, deleteTest } from "./copies";
export type { CopyResult, DeleteResult } from "./copies";
export type { ChangeInput } from "./changes";
export { exportTest, keptPicture } from "./export";
export type { KeptPicture } from "./export";
export { hideTest, publishTest, readNewTestsNews } from "./states";
export { noteTestOpened, openedTests } from "./opened";
export type { Opening } from "./opened";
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
export { detailsFor, publishedIndex, publishedTests } from "./published";
export type { IndexedTest, ListedTest } from "./published";
export { NEW_TESTS_MAIL, newTestsMailJob } from "./announce";
export type { NewTestsMailDeps, NewTestsMailRequest } from "./announce";
export { checkTestRecordings } from "./checks";
export type { CheckDeps } from "./checks";
export { brokenLines, recordingSummary } from "./recordings";
export type { PartRecording, RecordingState } from "./recordings";
export {
  checkPublishedRecordings,
  MAX_BROKEN_IN_MAIL,
  RECORDING_CHECKS,
  RECORDING_CHECKS_CRON,
  RECORDING_CHECKS_TIME_ZONE,
  recordingChecksJob,
  unplayableTests,
} from "./recordings-job";
export type {
  BrokenTest,
  RecordingChecksDeps,
  RecordingsMailRequest,
  UnplayableTest,
} from "./recordings-job";
export { videoCheck, VIDEO_WORDS, youtubeCheck } from "./video-check";
export type { Fetch, VideoCheck, VideoFacts } from "./video-check";
export { pictureAddresses, recordingAddresses } from "./play";
export type { PictureAddress, RecordingAddress } from "./play";
export { createTest, saveTestWork, testWorkFor } from "./work";
export { chooseListeningKind, type KindChoiceResult } from "./kind-choice";
export type { NewTestInput, SaveWorkResult, TestWork, VideoState, WorkFacts } from "./work";
export { addWorkFile, workAddresses } from "./work-media";
export type { WorkAddress, WorkFileInput, WorkFileResult } from "./work-media";
export { checkOneVideo } from "./checks";
export { changeListeningTimes, listeningTimes } from "./times";
export type { PartTimes } from "./times";
