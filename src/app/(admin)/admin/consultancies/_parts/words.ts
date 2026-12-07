import { dateWords } from "@/lib/time";

/**
 * What the Consultancies pages say (ticket 13; stories 193 to 198; prototype: Admin,
 * Consultancies): what each action did or why it was refused, the code's state and each link's
 * state in words, and the rows of the Students' CSV. Pure, for the page and the tests.
 */

export type Said = { readonly text: string; readonly failed: boolean };
export type StateKind = "ok" | "wait" | "off";

export type ConsultancyAction = "add" | "edit" | "switch";

/** What an admin action answered, as the page receives it. */
export type ConsultancyResult =
  | {
      readonly ok: true;
      readonly consultancy: { readonly name: string; readonly partnerCode: string };
    }
  | { readonly ok: true; readonly name: string }
  | { readonly ok: true; readonly active: boolean; readonly partnerCode: string }
  | { readonly ok: false; readonly reason: string }
  | { readonly problem: "not-found" };

const GONE = "That Consultancy is no longer here. The list is up to date now.";

const REFUSALS: Readonly<Record<string, string>> = {
  "code-taken": "Another Consultancy already has this Partner Code.",
  "code-used":
    "Students have used this code, so it cannot be changed. Switch it off and add the Consultancy again with a new code.",
  invalid: "Check the fields marked above.",
};

function doneWords(result: ConsultancyResult & { readonly ok: true }): string {
  if ("consultancy" in result)
    return `${result.consultancy.name} added. Its Partner Code ${result.consultancy.partnerCode} is on.`;
  if ("active" in result)
    return result.active
      ? `${result.partnerCode} is on. Students can use it.`
      : `${result.partnerCode} is off. New Students cannot use it; linked Students stay linked.`;
  return "Saved.";
}

export function resultWords(_action: ConsultancyAction, result: ConsultancyResult): Said {
  if ("problem" in result) return { text: GONE, failed: true };
  if (result.ok) return { text: doneWords(result), failed: false };
  return { text: REFUSALS[result.reason] ?? GONE, failed: true };
}

export function codeStateWords(active: boolean): { text: string; kind: StateKind } {
  return active ? { text: "Code on", kind: "ok" } : { text: "Code off", kind: "off" };
}

export function linkStateWords(state: "waiting" | "approved"): { text: string; kind: StateKind } {
  return state === "approved"
    ? { text: "Linked", kind: "ok" }
    : { text: "Waiting for approval", kind: "wait" };
}

export type StudentRow = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly state: "waiting" | "approved";
  readonly askedAt: Date;
  readonly joinedAt: Date;
};

/** The Students' CSV rows (story 197): a head row, then one row per Student. */
export function studentsCsv(rows: readonly StudentRow[], code: string): string[][] {
  return [
    ["Name", "Email", "Partner Code", "Consultancy Link", "Code entered", "Joined Solvix"],
    ...rows.map((row) => [
      row.name,
      row.email,
      code,
      linkStateWords(row.state).text,
      dateWords(row.askedAt),
      dateWords(row.joinedAt),
    ]),
  ];
}

/** The Students' CSV as the server makes it, or why it could not. */
export type CsvResult =
  | { readonly ok: true; readonly fileName: string; readonly csv: string; readonly count: number }
  | { readonly ok: false; readonly reason: "not-found" };

/** "himal26-students.csv downloaded: 3 Students." */
export function downloadedWords(fileName: string, count: number): string {
  return `${fileName} downloaded: ${String(count)} Student${count === 1 ? "" : "s"}.`;
}
