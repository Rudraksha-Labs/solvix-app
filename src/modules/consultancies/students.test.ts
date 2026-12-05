import { randomUUID } from "node:crypto";

import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { freshTestDatabase } from "@tests/support/database";

import {
  addConsultancy,
  approveLink,
  askForLink,
  openLinksOf,
  rejectLink,
  studentLink,
  studentLinkIds,
  waitingLinks,
} from "./index";

// Ticket 40 (stories 182 to 184 and 191): the Students list shows each Student's Consultancy and
// the state of their link, and filters by Consultancy (a waiting Student is found under the one
// they asked for); a Student's page shows who approved the link, and its history of actions
// reads every link the Student ever had.

const database = freshTestDatabase();
const ADMIN = randomUUID();
const NOW = new Date("2026-12-10T06:00:00Z");
let counter = 0;

async function consultancy(name: string): Promise<{ id: string; code: string }> {
  counter += 1;
  const code = `STUD${String(counter).padStart(4, "0")}`;
  const result = await addConsultancy(database().db, ADMIN, {
    ...{ name, contactPerson: "Ram Thapa", phone: "", email: "", note: "" },
    partnerCode: code,
  });
  if (!result.ok) throw new Error(result.reason);
  return { id: result.consultancy.id, code };
}

async function asked(code: string, studentId: string): Promise<string> {
  const deps = { db: database().db, limiter: createRateLimiter(memoryRateLimitStore()) };
  await askForLink(deps, studentId, { code }, { address: "203.0.113.9" });
  const link = (await waitingLinks(database().db)).find((item) => item.studentId === studentId);
  if (link === undefined) throw new Error("no waiting link");
  return link.linkId;
}

describe("each Student's open link (stories 182 and 183)", () => {
  it("answers the waiting or approved link with its Consultancy; a rejected one is absent", async () => {
    const himal = await consultancy("Himal Education");
    const id = { waiting: randomUUID(), linked: randomUUID(), rejected: randomUUID() };
    await asked(himal.code, id.waiting);
    const linkId = await asked(himal.code, id.linked);
    await approveLink(database().db, { linkId, adminId: ADMIN, at: NOW });
    await rejectLink(database().db, {
      ...{ linkId: await asked(himal.code, id.rejected), adminId: ADMIN },
      ...{ reason: "Not ours", at: NOW },
    });
    const links = await openLinksOf(database().db, [...Object.values(id), "x"]);
    expect(links.get(id.waiting)).toEqual({
      consultancyId: himal.id,
      consultancy: "Himal Education",
      state: "waiting",
    });
    expect(links.get(id.linked)).toMatchObject({ state: "approved" });
    expect(links.has(id.rejected)).toBe(false);
    expect(links.has(randomUUID())).toBe(false);
    expect((await openLinksOf(database().db, null)).get(id.linked)).toMatchObject({
      consultancyId: himal.id,
    });
    expect(await openLinksOf(database().db, [])).toEqual(new Map());
  });
});

describe("a Student's link on their page, and every link for the history (stories 184, 191)", () => {
  it("says who decided the link, and lists every link id the Student had", async () => {
    const lake = await consultancy("Lakeview Study");
    const studentId = randomUUID();
    const first = await asked(lake.code, studentId);
    await rejectLink(database().db, {
      linkId: first,
      adminId: ADMIN,
      reason: "Ask again",
      at: NOW,
    });
    const second = await asked(lake.code, studentId);
    await approveLink(database().db, { linkId: second, adminId: ADMIN, at: NOW });
    expect(await studentLink(database().db, studentId)).toMatchObject({
      state: "approved",
      decidedBy: ADMIN,
    });
    expect((await studentLinkIds(database().db, studentId)).toSorted()).toEqual(
      [first, second].toSorted(),
    );
    expect(await studentLinkIds(database().db, "x")).toEqual([]);
  });
});
