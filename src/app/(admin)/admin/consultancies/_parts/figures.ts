import "server-only";

import type { Executor } from "@/lib/db";
import { linkFigures, type ConsultancyListItem } from "@/modules/consultancies";
import { standingsOf } from "@/modules/premium";

import type { ConsultancyRow } from "./consultancy-list";

/**
 * Each Consultancy's Students now (story 196), put together from the modules that own them:
 * waiting and linked Students from Consultancies, who of the linked is on a Trial or paying from
 * Premium, read at this moment.
 */
export async function withFigures(
  db: Executor,
  items: readonly ConsultancyListItem[],
  now: Date,
): Promise<readonly ConsultancyRow[]> {
  const figures = await linkFigures(db);
  const linked = [...figures.values()].flatMap((entry) => entry.linkedStudentIds);
  const standings = await standingsOf(db, linked, now);
  return items.map((item) => {
    const entry = figures.get(item.id);
    const ids = entry?.linkedStudentIds ?? [];
    return {
      ...item,
      waiting: entry?.waiting ?? 0,
      onTrial: ids.filter((id) => standings.onTrial.has(id)).length,
      paying: ids.filter((id) => standings.paying.has(id)).length,
    };
  });
}
