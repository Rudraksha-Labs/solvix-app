import type { TestKind, TestModule } from "@/lib/test-format";
import { IMPORT_LIMITS } from "@/lib/forms/test-import";
import type { ZipRefusal } from "@/lib/zip/server";

/**
 * What an import reports (story 212): every Test as accepted, accepted as a Draft (with why it
 * cannot be published yet), or refused with every problem at once; and the files refused before
 * any Test was read. These words are shown to the Admin as plain text and kept on the Import
 * record.
 */

export type ImportOutcome = "accepted" | "draft" | "refused";

export type ImportedTest = {
  /** The Test's folder inside the zip; "" for its top level. */
  readonly folder: string;
  readonly title: string | null;
  readonly outcome: ImportOutcome;
  readonly testId: string | null;
  readonly module: TestModule | null;
  readonly kind: TestKind | null;
  /** Refused: every problem. */
  readonly problems: readonly string[];
  /** A Draft: why it cannot be published yet. */
  readonly reasons: readonly string[];
  readonly notes: readonly string[];
};

export type ImportReport = {
  readonly importId: string;
  /** Why the whole zip was refused, when it was; then nothing was read or kept. */
  readonly refusedWhole: string | null;
  /** Files refused before any Test was read: hidden files and files of other kinds. */
  readonly fileProblems: readonly string[];
  readonly tests: readonly ImportedTest[];
};

const MB = 1_000_000;

/** Why a whole zip is refused, in the checker's words. */
export function wholeRefusalWords(refusal: ZipRefusal | { readonly reason: "too_large" }): string {
  switch (refusal.reason) {
    case "too_large":
      return `the zip is larger than ${String(IMPORT_LIMITS.zipBytes / MB)} MB; the whole zip is refused`;
    case "unreadable":
      return "this is not a readable zip file";
    case "too_many_files":
      return `the zip holds ${String(refusal.count)} files, more than ${String(IMPORT_LIMITS.files)}; the whole zip is refused`;
    case "too_large_unpacked":
      return `the zip would unpack to more than ${String(IMPORT_LIMITS.unpackedBytes / MB)} MB; the whole zip is refused`;
    case "unsafe_path":
      return `${refusal.name}: an unsafe path inside the zip; the whole zip is refused`;
    case "link":
      return `${refusal.name}: a link inside the zip; the whole zip is refused`;
  }
}

/** A folder that is not a Test: files with no `test.json` beside them. */
export function strayFolder(folder: string, names: readonly string[]): ImportedTest {
  return {
    folder,
    title: null,
    outcome: "refused",
    testId: null,
    module: null,
    kind: null,
    problems: [`files with no test.json beside them: ${[...names].sort().join(", ")}`],
    reasons: [],
    notes: [],
  };
}

/** A Test refused, with every problem. */
export function refusedTest(
  folder: string,
  title: string | null,
  problems: readonly string[],
): ImportedTest {
  return {
    folder,
    title,
    outcome: "refused",
    testId: null,
    module: null,
    kind: null,
    problems,
    reasons: [],
    notes: [],
  };
}

/** The counts kept on the Import record. */
export function countsOf(tests: readonly ImportedTest[]): Readonly<Record<ImportOutcome, number>> {
  const count = (outcome: ImportOutcome): number =>
    tests.filter((test) => test.outcome === outcome).length;
  return { accepted: count("accepted"), draft: count("draft"), refused: count("refused") };
}
