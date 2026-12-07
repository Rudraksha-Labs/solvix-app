import type { ConsultancyFilter, TierFilter } from "@/lib/forms/students";
import { dateWords, nepalDaysBetween } from "@/lib/time";

/**
 * The Students list (ticket 40; stories 182, 183 and 192; prototype: Admin, Students): which ids
 * the filters keep or leave out, what each row says, and the rows of the CSV. Pure, for the page,
 * the server and the tests.
 */

export type CoverFact = { readonly rank: 1 | 2; readonly trial: boolean; readonly endsAt: Date };
export type LinkFact = {
  readonly consultancyId: string;
  readonly consultancy: string;
  readonly state: "waiting" | "approved";
};

export type IdFilters = {
  readonly include: readonly string[] | null;
  readonly exclude: readonly string[] | null;
};

function tierIds(tier: TierFilter, covers: ReadonlyMap<string, CoverFact>): IdFilters {
  if (tier === "all") return { include: null, exclude: null };
  if (tier === "0") return { include: null, exclude: [...covers.keys()] };
  const wanted = (cover: CoverFact) => {
    if (tier === "trial") return cover.trial;
    return !cover.trial && (tier === "premium" || String(cover.rank) === tier);
  };
  const include = [...covers].filter(([, cover]) => wanted(cover)).map(([id]) => id);
  return { include, exclude: null };
}

function consultancyIds(
  consultancy: ConsultancyFilter,
  links: ReadonlyMap<string, LinkFact>,
): IdFilters {
  if (consultancy === "all") return { include: null, exclude: null };
  if (consultancy === "none") return { include: null, exclude: [...links.keys()] };
  const include = [...links].filter(([, link]) => link.consultancyId === consultancy);
  return { include: include.map(([id]) => id), exclude: null };
}

function both(one: readonly string[] | null, two: readonly string[] | null) {
  if (one === null || two === null) return one ?? two;
  const kept = new Set(two);
  return one.filter((id) => kept.has(id));
}

/**
 * The ids the Tier and Consultancy filters keep (both must hold) and leave out (either), from
 * every Student's cover (Premium) and open link (Consultancies). A waiting Student is found under
 * the Consultancy they asked for, as in the prototype.
 */
export function idFilters(
  filters: { readonly tier: TierFilter; readonly consultancy: ConsultancyFilter },
  covers: ReadonlyMap<string, CoverFact>,
  links: ReadonlyMap<string, LinkFact>,
): IdFilters {
  const byTier = tierIds(filters.tier, covers);
  const byLink = consultancyIds(filters.consultancy, links);
  const exclude = [...(byTier.exclude ?? []), ...(byLink.exclude ?? [])];
  return {
    include: both(byTier.include, byLink.include),
    exclude: byTier.exclude === null && byLink.exclude === null ? null : exclude,
  };
}

/** One row of the list, put together from the modules that own each part. */
export type StudentRowShown = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly joinedAt: Date;
  readonly active: boolean;
  readonly tier: { readonly name: string; readonly rank: 0 | 1 | 2; readonly trial: boolean };
  /** When the Trial or the Premium Period now covering ends; null on the free Tier. */
  readonly endsAt: Date | null;
  readonly link: LinkFact | null;
  readonly attempts: number;
};

/** "2 days left", "1 day left", "Ends today". */
export function daysLeftWords(endsAt: Date, now: Date): string {
  const left = Math.max(0, nepalDaysBetween(now, endsAt));
  if (left === 0) return "Ends today";
  return left === 1 ? "1 day left" : `${String(left)} days left`;
}

export function linkWords(link: LinkFact | null): string {
  if (link === null) return "None";
  return link.state === "approved" ? "Linked" : "Waiting for approval";
}

/** The link's pill in the table: one short word, so the row keeps to one line (owner, 6 Dec). */
export function linkPillWords(link: LinkFact): string {
  return link.state === "approved" ? "Linked" : "Waiting";
}

export function accountWords(active: boolean): string {
  return active ? "Active" : "Deactivated";
}

/** "Showing 1–25 of 340 Students", "No Students match", over the total of every Student. */
export function countWords(shown: { total: number; page: number; perPage: number }): string {
  if (shown.total === 0) return "No Students match.";
  const first = (shown.page - 1) * shown.perPage + 1;
  const last = Math.min(shown.total, shown.page * shown.perPage);
  const noun = shown.total === 1 ? "Student" : "Students";
  return `Showing ${String(first)}–${String(last)} of ${String(shown.total)} ${noun}`;
}

/** The CSV's rows (story 192): a head row, then one row per Student, in plain words. */
export function studentsCsvRows(rows: readonly StudentRowShown[], now: Date): string[][] {
  return [
    [
      ...["Name", "Email", "Tier", "Trial", "Premium Period ends", "Consultancy"],
      ...["Consultancy Link", "Joined", "Account", "Attempts"],
    ],
    ...rows.map((row) => [
      row.name,
      row.email,
      row.tier.name,
      row.tier.trial && row.endsAt !== null ? `Trial, ${daysLeftWords(row.endsAt, now)}` : "",
      !row.tier.trial && row.endsAt !== null ? dateWords(row.endsAt) : "",
      row.link?.consultancy ?? "",
      linkWords(row.link),
      dateWords(row.joinedAt),
      accountWords(row.active),
      String(row.attempts),
    ]),
  ];
}

/** "solvix-students.csv downloaded: 3 Students." */
export function csvDoneWords(fileName: string, count: number): string {
  return `${fileName} downloaded: ${String(count)} Student${count === 1 ? "" : "s"}.`;
}
