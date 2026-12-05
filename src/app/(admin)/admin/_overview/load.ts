import "server-only";

import type { Executor } from "@/lib/db";
import { findStudents, studentsByIds } from "@/modules/accounts";
import { waitingLinks } from "@/modules/consultancies";
import { tierNames } from "@/modules/entitlements";
import { markingFigures, type NamedMarking } from "@/modules/marking";
import { coverCounts, periodsEndingSoon, waitingRequests } from "@/modules/premium";
import { bankCounts, unplayableTests } from "@/modules/question-bank";
import { oldestOpenTicket, openTicketCount } from "@/modules/support";

import type { OverviewFacts } from "./words";

/**
 * The admin Overview's facts (ticket 43; stories 180 and 181), each read from the module that
 * owns it: the Students from Accounts, who is paying or on a Trial and the Premium Requests and
 * Periods from Premium, the Tiers' names from Entitlements, the links from Consultancies, the
 * published Tests and the recordings from the Question Bank, the Markings from Marking and the
 * tickets from Support. Students' names come from Accounts for the few rows that name one.
 */

const EVERYONE = { query: "", include: null, exclude: null, offset: 0, limit: 0 } as const;

type Reads = Awaited<ReturnType<typeof readAll>>;

async function figures(db: Executor, at: Date) {
  const [students, covers, bank] = await Promise.all([
    findStudents(db, EVERYONE),
    coverCounts(db, at),
    bankCounts(db),
  ]);
  return { students: students.total, covers, published: bank.published };
}

async function waiting(db: Executor) {
  const [requests, links, names] = await Promise.all([
    waitingRequests(db),
    waitingLinks(db),
    tierNames(db),
  ]);
  return { requests, links, names };
}

async function attention(db: Executor, at: Date) {
  const [marking, unplayable, ending, tickets] = await Promise.all([
    markingFigures(db),
    unplayableTests(db),
    periodsEndingSoon(db, at),
    Promise.all([openTicketCount(db), oldestOpenTicket(db)]),
  ]);
  return { marking, unplayable, ending, tickets };
}

async function readAll(db: Executor, at: Date) {
  const [counted, waits, needs] = await Promise.all([
    figures(db, at),
    waiting(db),
    attention(db, at),
  ]);
  return { ...counted, ...waits, ...needs };
}

/** The Students the rows name: only the oldest of each kind, and those whose Premium ends. */
function namedIds(reads: Reads): readonly string[] {
  const ids = [
    reads.requests[0]?.studentId,
    reads.links[0]?.studentId,
    reads.marking.oldestFailed?.studentId,
    reads.marking.oldestFlagged?.studentId,
    reads.tickets[1]?.studentId,
    ...reads.ending.map((period) => period.studentId),
  ];
  return [...new Set(ids.filter((id) => id !== undefined))];
}

type NameOf = (studentId: string) => string;

function namedMarking(marking: NamedMarking | null, nameOf: NameOf) {
  return marking === null ? null : { name: nameOf(marking.studentId), title: marking.title };
}

function waitingFacts(reads: Reads, nameOf: NameOf) {
  const [request] = reads.requests;
  const [link] = reads.links;
  return {
    requests: {
      count: reads.requests.length,
      oldest:
        request === undefined
          ? null
          : {
              ...{ id: request.id, name: nameOf(request.studentId) },
              ...{ tier: reads.names[request.tierRank], sentAt: request.sentAt },
            },
    },
    links: {
      count: reads.links.length,
      oldest:
        link === undefined ? null : { name: nameOf(link.studentId), consultancy: link.consultancy },
    },
  };
}

function restFacts(reads: Reads, nameOf: NameOf) {
  const [count, oldest] = reads.tickets;
  const { marking } = reads;
  return {
    marking: {
      ...{ failed: marking.failed, flagged: marking.flagged },
      oldestFailed: namedMarking(marking.oldestFailed, nameOf),
      oldestFlagged: namedMarking(marking.oldestFlagged, nameOf),
    },
    unplayable: reads.unplayable,
    ending: reads.ending.map((period) => ({ ...period, name: nameOf(period.studentId) })),
    tickets: {
      count,
      oldest:
        oldest === null
          ? null
          : { number: oldest.number, name: nameOf(oldest.studentId), title: oldest.title },
    },
  };
}

/** Everything the Overview shows, at this moment. */
export async function overviewFacts(db: Executor, at: Date): Promise<OverviewFacts> {
  const reads = await readAll(db, at);
  const named = await studentsByIds(db, namedIds(reads));
  const names = new Map(named.map((student) => [student.id, student.name]));
  const nameOf: NameOf = (studentId) => names.get(studentId) ?? "A Student";
  return {
    ...{ students: reads.students, premium: reads.covers.premium, trial: reads.covers.trial },
    publishedTests: reads.published,
    ...waitingFacts(reads, nameOf),
    ...restFacts(reads, nameOf),
  };
}
