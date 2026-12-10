/**
 * The Marking module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Writing only: counted facts, the versioned checklist, the AI Provider port,
 * checklist-to-band rules, double and third marking, flags, the daily sample, band changes,
 * jobs, retries (ADR 0006).
 *
 * Interface, in words: Ask for a Marking; run it; list failed, flagged and sampled Markings; run
 * again; keep or change a band. Built so far. Ticket 30: the AI Provider port (`askChecklist`,
 * reading the AI Provider Setting at each call), its real adapters through the Vercel AI SDK
 * (`languageModelFor`), "Test the connection", and how Marking is kept steady. Ticket 31: the
 * counted facts (`countFacts`), the versioned checklist (`checklistFor`), the fixed rules that
 * turn answers and facts into bands, asking for a Marking when a Writing Module Mock is
 * submitted (`askForMarking`), the job that marks one task once (`MARK_WRITING`,
 * `markWritingJob`: paced, retried, then Failed; the Student told when ready), and the Marking
 * as a Result shows it (`attemptMarking`). Ticket 32: every answer marked twice in two fixed
 * arrangements and a third time when they disagree or the Writing band is out of line
 * (`arrangedChecklist`, `givenBands`, `outOfLine`); flags; the AI Marking page's reads
 * (`flaggedMarkings`, `failedMarkings`, `markingToRead`, `markingMonth`, `markingSample`) and acts
 * (`runAgain`, `keepBand`, `changeBand`); the daily sample (`markingSampleJob`). Ticket 43: the
 * admin Overview's failed and flagged-to-read figures with the oldest of each (`markingFigures`).
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { callOptionsFor, languageModelFor, takesPictures } from "./provider/adapters";
export { STAND_IN_PROVIDER, standInConnect } from "./provider/stand-in";
export type { Connect, ProviderConfig } from "./provider/adapters";
export { askModel } from "./provider/ask";
export type { AskOutcome } from "./provider/ask";
export type {
  ChecklistReply,
  OverallJudgement,
  ChecklistRequest,
  CommentPoint,
  CriterionComment,
} from "./provider/checklist";
export { problemWords } from "./provider/problems";
export type { ProviderProblem } from "./provider/problems";
export { checkTwice, SAMPLE_CHECKLIST, WEAK_SAMPLE, weakIsLower } from "./provider/check";
export { promptDocument } from "./provider/prompt-document";
export type { CheckLine, CheckResult } from "./provider/check";
export {
  askChecklist,
  askThrough,
  CONNECTION_CHECK,
  providerInUse,
  testConnection,
} from "./provider/port";
export type {
  ConnectionOutcome,
  MarkingOutcome,
  ProviderDeps,
  ProviderInUse,
} from "./provider/port";
export {
  CHECKLIST_VERSION,
  MARKINGS_PER_ANSWER,
  MAX_OUTPUT_TOKENS,
  SEED,
  TEMPERATURE,
} from "./steady";
export {
  CHECKLIST_LEVELS,
  checklistFor,
  criterionBands,
  FLOOR_WORDS,
  floorBand,
  levelBand,
  OVERALL_PULL,
  roundBand,
  taskBand,
  weighedBand,
  writingBand,
} from "./bands";
export type { ChecklistQuestion, CriterionBand } from "./bands";
export {
  AGREE_WITHIN,
  apartCriteria,
  ARRANGEMENTS,
  arrangedChecklist,
  givenBands,
  markingsAgree,
  OUT_OF_LINE_FROM,
  outOfLine,
} from "./agreement";
export type { Ordinal, OtherBands } from "./agreement";
export { countFacts } from "./facts";
export type { CountedFacts } from "./facts";
export { askForMarking } from "./request";
export { queueMarking } from "./queue";
export type { MarkingAsk } from "./request";
export { MARK_WRITING, markWritingJob } from "./job";
export { busyWaitSeconds, MARKING_MAX_TRIES } from "./run";
export type { MarkingDeps } from "./run";
export type { MailReady } from "./ready";
export { attemptMarking } from "./read";
export { attemptsToRead, flaggedMarkings, markingToRead } from "./review";
export { markingFigures } from "./figures";
export type { MarkingFigures, NamedMarking } from "./figures";
export { failedMarkings } from "./review-failed";
export type { FailedMarking } from "./review-failed";
export type { BandChange, Flags, MarkingRun, MarkingSummary, MarkingToRead, Read } from "./review";
export { changeBand, keepBand, runAgain } from "./review-act";
export type { BandChangeInput, Refused } from "./review-act";
export { markingMonth } from "./month";
export type { MarkingMonth } from "./month";
export {
  drawSample,
  MARKING_SAMPLE,
  MARKING_SAMPLE_CRON,
  MARKING_SAMPLE_TIME_ZONE,
  markingSample,
  markingSampleJob,
  SAMPLE_DAYS,
  SAMPLE_SIZE,
} from "./sample";
export type { MarkingSample } from "./sample";
export type { OutOfLine } from "./settle";
export type { CriterionMarking, MarkingView, TaskMarking } from "./read";
