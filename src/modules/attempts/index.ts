/**
 * The Attempts module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Starting, the clock, saving answers, submitting, the sweep (ADR 0004).
 *
 * Interface, in words: Start; save an answer; submit; the Attempt in progress; submit those past
 * their deadline. Built (ticket 19): the start page's facts and starting in one transaction
 * (Entitlements asked and counted, one Attempt in progress, the entitlement copied); opening an
 * Attempt with its sheet (never its answers), its answers and the server's clock; saving within
 * the deadline plus 30 seconds; submitting by the Student or the clock, safe twice; the sweep
 * job; and the submitted Attempt as its Result is built from (ticket 23: the version, the answers,
 * the entitlement copy and the band table copied at the start). Ticket 24: every submitted Attempt
 * of one Student (`finishedAttempts`), and which Modules can be taken (`takeableModule`).
 * Ticket 34: one page of a Student's submitted Attempts of one kind and Module, newest first, with
 * how many there are (`finishedAttemptsPage`). Ticket 35: one Student's submitted Attempts on one
 * Test (`finishedAttemptsOfTest`) and the order of all their submitted Attempts
 * (`submittedOrder`), for retakes. Ticket 25: Listening. Its timer starts with "Start the recording" (`startRecording`), the place
 * in the recording only moves forward (`reportRecording`), the last part's end brings the
 * checking time, and a recording that never started can cancel the Attempt (`cancelAttempt`).
 * Ticket 27: Writing. Its tasks reach the browser without their Model Answers, each task's
 * picture by a short-lived address; each task's text is saved under the task's place in the Test
 * (1 or 2), up to `WRITING_MAX` characters.
 *
 * Ticket 41: what a support ticket may name from the Student's own Attempt (`attemptAbout`).
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { attemptAbout } from "./about";
export type { AttemptAbout } from "./about";
export { attemptDiagrams } from "./diagrams";
export type { DiagramsInput, ResultDiagram } from "./diagrams";
export { openAttempt } from "./open";
export type { OpenAttempt, OpenInput, RunningAttempt } from "./open";
export { OVERDUE_ATTEMPTS, OVERDUE_ATTEMPTS_CRON, overdueAttemptsJob } from "./overdue-job";
export type { OverdueAttemptsDeps } from "./overdue-job";
export { finishedAttempt } from "./finished";
export type { FinishedAttempt } from "./finished";
export { finishedAttempts } from "./finished-all";
export type { SubmittedAttempt } from "./finished-all";
export { finishedAttemptsPage, submittedCounts } from "./finished-page";
export type { FinishedPage, FinishedPageInput } from "./finished-page";
export { finishedAttemptsOfTest, submittedOrder } from "./finished-test";
export type { FinishedOfTestInput, SubmittedOrder } from "./finished-test";
export { cancelAttempt, reportRecording, SOUND_CHECK_MS, startRecording } from "./listening";
export { HOLD_SECONDS } from "./listening-clock";
export { holdRecording, releaseRecording } from "./listening-hold";
export type { HoldInput, HoldResult } from "./listening-hold";
export type {
  CancelResult,
  RecordingPlace,
  RecordingState,
  ReportInput,
  ReportResult,
  StartRecordingResult,
} from "./listening";
export { GRACE_MS } from "./rows";
export { attemptInProgress, takeableModule } from "./running";
export type { InProgress } from "./running";
export { saveAnswers } from "./save";
export type { AnswerInput, SaveInput, SaveResult } from "./save";
export { sheetFor } from "./sheet";
export type {
  ListeningSheet,
  ReadingSheet,
  SheetChoice,
  SheetGroup,
  SheetPart,
  SheetPassage,
  SheetQuestion,
  SheetRecording,
  SheetTask,
  TestSheet,
  WritingSheet,
} from "./sheet";
export { startAttempt, startFacts } from "./start";
export type { StartFacts, StartInput, StartResult, StartTask } from "./start";
export { submitAttempt, submitOverdueAttempts } from "./submit";
export type { SubmitInput, SubmitResult, SweptAttempt } from "./submit";
