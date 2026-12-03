import { MODULES, TEST_KINDS, type TestKind, type TestModule } from "@/lib/test-format";
import type { BankFilter, ImportOutcome, TestState } from "@/modules/question-bank";

/**
 * The Question Bank's words (ticket 17; prototype: Admin, Question Bank and Import a Test), in
 * the glossary's terms. Text from an upload is always shown as typed, never as HTML.
 */

export const STATE_WORDS: Readonly<Record<TestState, string>> = {
  draft: "Draft",
  published: "Published",
  hidden: "Hidden",
};

/** The states in the order the filter offers them (prototype: Admin, Question Bank). */
export const STATE_ORDER = ["published", "draft", "hidden"] as const satisfies readonly TestState[];

export const MODULE_WORDS: Readonly<Record<TestModule, string>> = {
  reading: "Reading",
  listening: "Listening",
  writing: "Writing",
  speaking: "Speaking",
};

export const KIND_WORDS: Readonly<Record<TestKind, string>> = {
  express: "Express Mock",
  module: "Module Mock",
};

function tests(count: number): string {
  return count === 1 ? "1 Test" : `${String(count)} Tests`;
}

export function bankHead(published: number): string {
  return published === 0 ? "No Tests published yet" : `${tests(published)} published`;
}

export function countLine(shown: number, all: number): string {
  return `${String(shown)} of ${String(all)} shown`;
}

/** The list's address with one filter changed; the others are kept. */
export function bankHref(filter: BankFilter, change: BankFilter): string {
  const next = { ...filter, ...change };
  const search = new URLSearchParams();
  (["state", "module", "kind"] as const).forEach((key) => {
    const value = next[key];
    if (value !== undefined) search.set(key, value);
  });
  const query = search.toString();
  return query === "" ? "/admin/tests" : `/admin/tests?${query}`;
}

export function whyHead(state: TestState): string {
  return state === "hidden"
    ? "Hidden, and cannot be published again yet:"
    : "Cannot be published yet:";
}

const SHOWN_REASONS = 4;

export function whyLine(problems: readonly string[]): string {
  const shown = problems.slice(0, SHOWN_REASONS).join("; ");
  const more = problems.length - SHOWN_REASONS;
  return more > 0 ? `${shown}; and ${String(more)} more.` : `${shown}.`;
}

/** A problem's place ("Question 3") and the rest, so the place can be bold; "" when it has none. */
export function placeAndRest(problem: string): readonly [string, string] {
  const at = problem.indexOf(":");
  return at > 0 ? [problem.slice(0, at), problem.slice(at)] : ["", problem];
}

type ReportSum = {
  readonly refusedWhole: string | null;
  readonly tests: readonly { readonly outcome: ImportOutcome }[];
};

export function reportHead(report: ReportSum): string {
  if (report.refusedWhole !== null) return "Nothing was imported";
  if (report.tests.length === 0) return "No Test was found in the upload";
  const counted = (outcome: ImportOutcome) =>
    report.tests.filter((test) => test.outcome === outcome).length;
  return `${tests(counted("accepted"))} accepted, ${String(counted("draft"))} as a Draft, ${String(counted("refused"))} refused`;
}

/** An Import record's outcome in words: "2 imported, 1 as a Draft, 0 refused". */
export function importCounts(record: {
  readonly accepted: number;
  readonly drafts: number;
  readonly refused: number;
}): string {
  return `${String(record.accepted)} imported, ${String(record.drafts)} as a Draft, ${String(record.refused)} refused`;
}

export const ADD_FILE_ACCEPT: Readonly<Record<"image" | "audio", string>> = {
  image: ".png,.jpg,.jpeg,.webp",
  audio: ".mp3,.m4a",
};

const ADD_FAILED = "The file was not added. Check the connection and try again.";

/** Why a file was not added, from the server's answer; nothing when it was added. */
export function addFileProblem(status: number, body: unknown): readonly string[] {
  if (status >= 200 && status < 300) return [];
  if (status === 413) return ["The file is larger than 50 MB."];
  if (
    typeof body === "object" &&
    body !== null &&
    "problems" in body &&
    Array.isArray(body.problems)
  )
    return body.problems.filter((item): item is string => typeof item === "string");
  return [ADD_FAILED];
}

/** What a later Release brings that this Test uses (README section 12). */
export function laterReleaseLine(parts: readonly string[]): string {
  return `Uses what a later Release of Solvix brings: ${parts.join("; ")}. It stays a Draft until then.`;
}

type BankSelect = {
  readonly key: "module" | "kind";
  readonly label: string;
  readonly options: readonly (readonly [string, string])[];
  readonly change: (value: string) => BankFilter;
};

/** The filter bar's two selects: the Module and the Test Kind, "" for all. */
export const BANK_SELECTS: readonly BankSelect[] = [
  {
    key: "module",
    label: "Module",
    options: [["", "All Modules"], ...MODULES.map((item) => [item, MODULE_WORDS[item]] as const)],
    change: (value) => ({ module: MODULES.find((item) => item === value) }),
  },
  {
    key: "kind",
    label: "Test Kind",
    options: [["", "Both kinds"], ...TEST_KINDS.map((item) => [item, KIND_WORDS[item]] as const)],
    change: (value) => ({ kind: TEST_KINDS.find((item) => item === value) }),
  },
];
