/**
 * The Marking module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Writing only: counted facts, the versioned checklist, the AI Provider port,
 * checklist-to-band rules, double and third marking, flags, the daily sample, band changes,
 * jobs, retries (ADR 0006).
 *
 * Interface, in words: Ask for a Marking; run it; list failed, flagged and sampled Markings; run
 * again; keep or change a band. Built so far (ticket 30): the AI Provider port (`askChecklist`,
 * reading the AI Provider Setting at each call), its real adapters through the Vercel AI SDK
 * (`languageModelFor`), "Test the connection", and how Marking is kept steady.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { languageModelFor } from "./provider/adapters";
export type { Connect, ProviderConfig } from "./provider/adapters";
export { askModel } from "./provider/ask";
export type { AskOutcome } from "./provider/ask";
export type { ChecklistReply, ChecklistRequest, WentWrong } from "./provider/checklist";
export { problemWords } from "./provider/problems";
export type { ProviderProblem } from "./provider/problems";
export { checkTwice, SAMPLE_CHECKLIST } from "./provider/check";
export type { CheckLine, CheckResult } from "./provider/check";
export { askChecklist, CONNECTION_CHECK, testConnection } from "./provider/port";
export type { ConnectionOutcome, MarkingOutcome, ProviderDeps } from "./provider/port";
export { CHECKLIST_VERSION, MARKINGS_PER_ANSWER, SEED, TEMPERATURE } from "./steady";
