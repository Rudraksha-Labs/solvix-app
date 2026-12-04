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
 * as a Result shows it (`attemptMarking`).
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { languageModelFor } from "./provider/adapters";
export { STAND_IN_PROVIDER, standInConnect } from "./provider/stand-in";
export type { Connect, ProviderConfig } from "./provider/adapters";
export { askModel } from "./provider/ask";
export type { AskOutcome } from "./provider/ask";
export type {
  ChecklistReply,
  ChecklistRequest,
  CommentPoint,
  CriterionComment,
} from "./provider/checklist";
export { problemWords } from "./provider/problems";
export type { ProviderProblem } from "./provider/problems";
export { checkTwice, SAMPLE_CHECKLIST } from "./provider/check";
export type { CheckLine, CheckResult } from "./provider/check";
export { askChecklist, CONNECTION_CHECK, testConnection } from "./provider/port";
export type { ConnectionOutcome, MarkingOutcome, ProviderDeps } from "./provider/port";
export { CHECKLIST_VERSION, MARKINGS_PER_ANSWER, SEED, TEMPERATURE } from "./steady";
export {
  CHECKLIST_LEVELS,
  checklistFor,
  criterionBands,
  FLOOR_WORDS,
  floorBand,
  roundBand,
  taskBand,
  writingBand,
} from "./bands";
export type { ChecklistQuestion, CriterionBand } from "./bands";
export { countFacts } from "./facts";
export type { CountedFacts } from "./facts";
export { askForMarking } from "./request";
export { queueMarking } from "./queue";
export type { MarkingAsk } from "./request";
export { MARK_WRITING, markWritingJob } from "./job";
export { MARKING_MAX_TRIES } from "./run";
export type { MarkingDeps } from "./run";
export type { MailReady } from "./ready";
export { attemptMarking } from "./read";
export type { CriterionMarking, MarkingView, TaskMarking } from "./read";
