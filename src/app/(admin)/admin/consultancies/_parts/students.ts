import "server-only";

import type { Executor } from "@/lib/db";
import { studentsByIds } from "@/modules/accounts";
import { consultancyLinksOf } from "@/modules/consultancies";

import type { StudentRow } from "./words";

/**
 * A Consultancy's Students (story 197): who joined with its code, waiting or approved, oldest
 * first, with their names and emails from Accounts (each module reads only its own tables).
 */
export async function consultancyStudents(
  db: Executor,
  consultancyId: string,
): Promise<readonly StudentRow[]> {
  const links = await consultancyLinksOf(db, consultancyId);
  const people = new Map(
    (
      await studentsByIds(
        db,
        links.map((link) => link.studentId),
      )
    ).map((p) => [p.id, p]),
  );
  return links.flatMap((link) => {
    const person = people.get(link.studentId);
    if (person === undefined) return [];
    const { id, name, email, joinedAt } = person;
    return [{ id, name, email, state: link.state, askedAt: link.askedAt, joinedAt }];
  });
}
