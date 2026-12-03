import { randomUUID } from "node:crypto";

import { adminActionsAbout } from "@/lib/admin-actions";
import { createRateLimiter, memoryRateLimitStore, type RateLimiter } from "@/lib/rate-limit";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  addConsultancy,
  askForLink,
  consultancyDetail,
  consultancyLinksOf,
  CONSULTANCY_LIMITS,
  editConsultancy,
  listConsultancies,
  studentLink,
  switchPartnerCode,
} from "./index";
import { consultancyLinks } from "./tables";

/**
 * Ticket 13: Consultancies and Partner Codes (stories 3, 4, 19 and 193 to 198), through the
 * module's public interface against a real PostgreSQL database. An Admin adds and edits a
 * Consultancy and its one code, switches the code off and on; a Student enters a code and their
 * Consultancy Link waits for an Admin (approving is ticket 15).
 */

const database = freshTestDatabase();
const ADMIN = randomUUID();
const ADDRESS = "203.0.113.9";
const UNKNOWN = { ok: false, reason: "unknown" };

let limiter: RateLimiter;
let counter = 0;

beforeEach(() => {
  limiter = createRateLimiter(memoryRateLimitStore());
});

function details(code: string, name = "Himal Education"): Record<string, string> {
  return {
    name,
    contactPerson: "Ram Thapa",
    phone: "+977 9801234567",
    email: "ram@himal.example",
    note: "Met at the fair",
    partnerCode: code,
  };
}

/** A fresh code no other test uses. */
function newCode(): string {
  counter += 1;
  return `CODE${String(counter).padStart(4, "0")}`;
}

async function added(code = newCode(), name?: string): Promise<{ id: string; code: string }> {
  const result = await addConsultancy(database().db, ADMIN, details(code, name));
  if (!result.ok) throw new Error(`could not add: ${result.reason}`);
  return { id: result.consultancy.id, code };
}

function ask(studentId: string, code: string, address = ADDRESS) {
  return askForLink({ db: database().db, limiter }, studentId, { code }, { address });
}

describe("adding a Consultancy (stories 193 and 194)", () => {
  it("keeps its details and its code in capitals, switched on, and records who added it", async () => {
    const result = await addConsultancy(database().db, ADMIN, details("himal26a"));
    expect(result).toMatchObject({ ok: true, consultancy: { partnerCode: "HIMAL26A" } });
    const id = result.ok ? result.consultancy.id : "";
    expect(await consultancyDetail(database().db, id)).toEqual({
      id,
      name: "Himal Education",
      contactPerson: "Ram Thapa",
      phone: "+977 9801234567",
      email: "ram@himal.example",
      note: "Met at the fair",
      partnerCode: "HIMAL26A",
      codeActive: true,
      codeUsed: false,
      studentsJoined: 0,
    });
    const record = await adminActionsAbout(database().db, "consultancy", id);
    expect(record).toEqual([
      expect.objectContaining({ adminId: ADMIN, what: "added the Consultancy with code HIMAL26A" }),
    ]);
  });

  it("refuses a code another Consultancy has, in any case", async () => {
    const first = await added();
    const again = await addConsultancy(database().db, ADMIN, details(first.code.toLowerCase()));
    expect(again).toEqual({ ok: false, reason: "code-taken" });
  });

  it.each([
    ["a code of the wrong shape", { partnerCode: "AB-1" }],
    ["no name", { name: "" }],
    ["an unknown field", { codeActive: "false" }],
    ["markup in the contact person", { contactPerson: "<img src=x onerror=alert(1)>" }],
  ])("refuses %s and stores nothing", async (_case, change) => {
    const before = await listConsultancies(database().db);
    const result = await addConsultancy(database().db, ADMIN, { ...details(newCode()), ...change });
    expect(result).toEqual({ ok: false, reason: "invalid" });
    expect(await listConsultancies(database().db)).toHaveLength(before.length);
  });

  it("keeps a hostile note as plain text", async () => {
    for (const note of HOSTILE_STRINGS) {
      const result = await addConsultancy(database().db, ADMIN, { ...details(newCode()), note });
      const id = result.ok ? result.consultancy.id : "";
      expect((await consultancyDetail(database().db, id))?.note).toBe(note.trim());
    }
  });

  it("enforces one code per Consultancy, unique ignoring case, in the database too", async () => {
    const first = await added();
    const twice = Promise.all([
      addConsultancy(database().db, ADMIN, details(`${first.code}X`)),
      addConsultancy(database().db, ADMIN, details(`${first.code}X`.toLowerCase())),
    ]);
    const outcomes = (await twice).map((result) => (result.ok ? "added" : result.reason));
    expect(outcomes.sort()).toEqual(["added", "code-taken"]);
  });
});

describe("the list of Consultancies (story 196)", () => {
  it("shows each with its contact, code, state and how many Students joined with it", async () => {
    const one = await added(newCode(), "Aaa First Consultancy");
    await ask(randomUUID(), one.code);
    await ask(randomUUID(), one.code);
    const list = await listConsultancies(database().db);
    expect(list.find((item) => item.id === one.id)).toEqual({
      id: one.id,
      name: "Aaa First Consultancy",
      contactPerson: "Ram Thapa",
      phone: "+977 9801234567",
      partnerCode: one.code,
      codeActive: true,
      studentsJoined: 2,
    });
    const names = list.map((item) => item.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
});

describe("editing a Consultancy (story 198)", () => {
  it("changes the details and records it", async () => {
    const one = await added();
    const result = await editConsultancy(database().db, ADMIN, {
      ...details(one.code),
      consultancyId: one.id,
      name: "Himal Education Pvt. Ltd.",
      phone: "",
      email: "",
      note: "",
    });
    expect(result).toEqual({ ok: true, name: "Himal Education Pvt. Ltd." });
    expect(await consultancyDetail(database().db, one.id)).toMatchObject({
      name: "Himal Education Pvt. Ltd.",
      phone: "",
      email: "",
      note: "",
    });
    const record = await adminActionsAbout(database().db, "consultancy", one.id);
    expect(record.map((line) => line.what)).toContain("changed the Consultancy's details");
  });

  it("changes a code no Student has used, and the old code no longer works", async () => {
    const one = await added();
    const changed = `${one.code}N`;
    const result = await editConsultancy(database().db, ADMIN, {
      ...details(changed.toLowerCase()),
      consultancyId: one.id,
    });
    expect(result).toEqual({ ok: true, name: "Himal Education" });
    expect((await consultancyDetail(database().db, one.id))?.partnerCode).toBe(changed);
    const record = await adminActionsAbout(database().db, "consultancy", one.id);
    expect(record.map((line) => line.what)).toContain(
      `changed the Partner Code from ${one.code} to ${changed}`,
    );
    expect(await ask(randomUUID(), one.code)).toEqual({ ok: false, reason: "unknown" });
  });

  it("never changes a code a Student has used, even one whose link was later refused", async () => {
    const one = await added();
    await ask(randomUUID(), one.code);
    expect((await consultancyDetail(database().db, one.id))?.codeUsed).toBe(true);
    const result = await editConsultancy(database().db, ADMIN, {
      ...details(`${one.code}Z`),
      consultancyId: one.id,
    });
    expect(result).toEqual({ ok: false, reason: "code-used" });
    expect((await consultancyDetail(database().db, one.id))?.partnerCode).toBe(one.code);
  });

  it("keeps the details of a used code's Consultancy editable when the code is sent unchanged", async () => {
    const one = await added();
    await ask(randomUUID(), one.code);
    const result = await editConsultancy(database().db, ADMIN, {
      ...details(one.code, "Renamed"),
      consultancyId: one.id,
    });
    expect(result).toEqual({ ok: true, name: "Renamed" });
  });

  it("refuses a code another Consultancy has", async () => {
    const one = await added();
    const two = await added();
    const result = await editConsultancy(database().db, ADMIN, {
      ...details(one.code),
      consultancyId: two.id,
    });
    expect(result).toEqual({ ok: false, reason: "code-taken" });
  });

  it("answers not found for a Consultancy that does not exist, and invalid for wrong input", async () => {
    const missing = { ...details(newCode()), consultancyId: randomUUID() };
    expect(await editConsultancy(database().db, ADMIN, missing)).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(await editConsultancy(database().db, ADMIN, { consultancyId: "x" })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("switching a code off and on (story 195)", () => {
  it("stops new Students using it, keeps those who used it, and records each change", async () => {
    const one = await added();
    const early = randomUUID();
    await ask(early, one.code);
    const off = await switchPartnerCode(database().db, ADMIN, {
      consultancyId: one.id,
      active: "off",
    });
    expect(off).toEqual({ ok: true, active: false, partnerCode: one.code });
    expect(await ask(randomUUID(), one.code)).toEqual({ ok: false, reason: "unknown" });
    expect(await studentLink(database().db, early)).toMatchObject({ state: "waiting" });

    await switchPartnerCode(database().db, ADMIN, { consultancyId: one.id, active: "on" });
    expect(await ask(randomUUID(), one.code)).toMatchObject({ ok: true });
    const record = await adminActionsAbout(database().db, "consultancy", one.id);
    expect(record.map((line) => line.what)).toEqual(
      expect.arrayContaining([
        `switched the Partner Code ${one.code} off`,
        `switched the Partner Code ${one.code} on`,
      ]),
    );
  });

  it("answers not found for an unknown Consultancy and invalid for wrong input", async () => {
    expect(
      await switchPartnerCode(database().db, ADMIN, { consultancyId: randomUUID(), active: "on" }),
    ).toEqual({ ok: false, reason: "not-found" });
    expect(await switchPartnerCode(database().db, ADMIN, { active: "on" })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("a Student entering a Partner Code (stories 3 and 4)", () => {
  it("finds the Consultancy, in any case, and leaves a Consultancy Link waiting", async () => {
    const one = await added(newCode(), "Lakeview Study Abroad");
    const student = randomUUID();
    const result = await ask(student, ` ${one.code.toLowerCase()} `);
    expect(result).toEqual({ ok: true, consultancy: "Lakeview Study Abroad" });
    const link = await studentLink(database().db, student);
    expect(link).toMatchObject({
      state: "waiting",
      consultancy: "Lakeview Study Abroad",
      partnerCode: one.code,
      decidedAt: null,
      reason: null,
    });
    expect(link?.askedAt).toBeInstanceOf(Date);
  });

  it("answers unknown for a code no Consultancy has, of any shape, and creates no link", async () => {
    const student = randomUUID();
    for (const code of ["NOSUCH99", "ab", "<script>", "' OR '1'='1"]) {
      expect(await ask(student, code)).toEqual({ ok: false, reason: "unknown" });
    }
    expect(await studentLink(database().db, student)).toBeNull();
  });

  it("asks for a code when none was typed, and refuses unknown fields", async () => {
    const deps = { db: database().db, limiter };
    const trier = { address: ADDRESS };
    expect(await askForLink(deps, randomUUID(), { code: "" }, trier)).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await askForLink(deps, randomUUID(), { code: "X", studentId: "x" }, trier)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("allows at most one waiting or approved link per Student", async () => {
    const one = await added();
    const two = await added();
    const student = randomUUID();
    await ask(student, one.code);
    expect(await ask(student, two.code)).toEqual({ ok: false, reason: "already" });
    expect((await studentLink(database().db, student))?.partnerCode).toBe(one.code);
  });

  it("enforces one waiting or approved link in the database, even for two requests at once", async () => {
    const one = await added();
    const student = randomUUID();
    const both = await Promise.all([ask(student, one.code), ask(student, one.code)]);
    expect(both.filter((result) => result.ok)).toHaveLength(1);
    const insert = database()
      .db.insert(consultancyLinks)
      .values({ studentId: student, consultancyId: one.id, codeEntered: one.code });
    await expect(insert).rejects.toThrow();
  });

  it("lets a Student whose link was refused ask again", async () => {
    const one = await added();
    const student = randomUUID();
    await database().db.insert(consultancyLinks).values({
      studentId: student,
      consultancyId: one.id,
      codeEntered: one.code,
      state: "rejected",
      reason: "Ask your Consultancy to confirm.",
    });
    expect(await studentLink(database().db, student)).toMatchObject({
      state: "rejected",
      reason: "Ask your Consultancy to confirm.",
    });
    expect(await ask(student, one.code)).toMatchObject({ ok: true });
    expect(await studentLink(database().db, student)).toMatchObject({ state: "waiting" });
  });

  it("slows down a Student guessing codes, by account (spec, Security)", async () => {
    const student = randomUUID();
    for (let tries = 0; tries < CONSULTANCY_LIMITS.partnerCode.byAccount.limit; tries += 1) {
      expect(await ask(student, `GUESS${String(tries)}A`)).toEqual(UNKNOWN);
    }
    const one = await added();
    expect(await ask(student, one.code)).toMatchObject({ ok: false, reason: "slow-down" });
    expect(await studentLink(database().db, student)).toBeNull();
  });

  it("slows down many Students guessing from one address (spec, Security)", async () => {
    const address = "198.51.100.7";
    for (let tries = 0; tries < CONSULTANCY_LIMITS.partnerCode.byAddress.limit; tries += 1)
      await ask(randomUUID(), "NOPE00", address);
    const one = await added();
    expect(await ask(randomUUID(), one.code, address)).toMatchObject({ reason: "slow-down" });
  });
});

describe("a Consultancy's Students (story 197)", () => {
  it("lists the Students who joined with its code, waiting or approved, oldest first", async () => {
    const one = await added();
    const other = await added();
    const first = randomUUID();
    const second = randomUUID();
    await ask(first, one.code);
    await ask(second, one.code);
    await ask(randomUUID(), other.code);
    const links = await consultancyLinksOf(database().db, one.id);
    expect(links.map((link) => link.studentId)).toEqual([first, second]);
    expect(links[0]).toMatchObject({
      studentId: first,
      state: "waiting",
      partnerCode: one.code,
      decidedAt: null,
    });
    expect(links[0]?.askedAt).toBeInstanceOf(Date);
  });

  it("answers no Consultancy and no Students for an id that is no one's", async () => {
    expect(await consultancyDetail(database().db, randomUUID())).toBeNull();
    expect(await consultancyDetail(database().db, "1 OR 1=1")).toBeNull();
    expect(await consultancyLinksOf(database().db, "not-an-id")).toEqual([]);
  });
});
