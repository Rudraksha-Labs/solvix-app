import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  deactivateStudentForm,
  endTrialForm,
  extraMocksForm,
  queryOf,
  reactivateStudentForm,
  startTrialForm,
  studentsCsvForm,
  studentsHref,
  studentsQuery,
} from "./students";

// Ticket 40 (stories 182 to 192): the Students list's address, the CSV download and the changes
// to one Student. One schema each, used by the page and again on the server (ADR 0010).

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

describe("the Students list's address (stories 182 and 183)", () => {
  it("reads the search, the filters and the page, with defaults", () => {
    expect(queryOf(studentsQuery.parse({}))).toEqual({
      q: "",
      tier: "all",
      consultancy: "all",
      page: 1,
    });
    const parsed = studentsQuery.parse({ q: " sita ", tier: "trial", consultancy: ID, page: "3" });
    expect(queryOf(parsed)).toEqual({ q: "sita", tier: "trial", consultancy: ID, page: 3 });
    expect(studentsQuery.parse({ consultancy: "none", tier: "2" })).toMatchObject({
      consultancy: "none",
      tier: "2",
    });
    expect(studentsQuery.parse({ tier: "premium" })).toMatchObject({ tier: "premium" });
  });

  it.each([
    ["an unknown field", { sort: "name" }],
    ["an unknown Tier", { tier: "plus" }],
    ["a Consultancy that is not an id", { consultancy: "1 OR 1=1" }],
    ["a page that is not a whole number", { page: "1.5" }],
    ["page nought", { page: "0" }],
    ["an over-long search", { q: "x".repeat(101) }],
    ["a search with markup", { q: "<script>" }],
    ["a search with a control character", { q: "a\u0000b" }],
  ])("refuses %s", (_case, values) => {
    expect(studentsQuery.safeParse(values).success).toBe(false);
  });

  it("makes the address back, leaving defaults out", () => {
    expect(studentsHref({})).toBe("/admin/students");
    expect(studentsHref({ q: "sita gurung", tier: "1", consultancy: "none", page: 2 })).toBe(
      "/admin/students?q=sita+gurung&tier=1&consultancy=none&page=2",
    );
    expect(studentsHref({ q: "", tier: "all", consultancy: "all", page: 1 })).toBe(
      "/admin/students",
    );
  });

  it("downloads the CSV with the same filters and no page", () => {
    expect(studentsCsvForm.check({ q: "sita", tier: "0", consultancy: "all" }).ok).toBe(true);
    expect(studentsCsvForm.check({ page: "2" }).ok).toBe(false);
  });
});

describe("the changes to one Student, each with a reason (stories 187 to 189)", () => {
  const forms = [
    ["deactivate", deactivateStudentForm],
    ["end the Trial", endTrialForm],
    ["start a Trial", startTrialForm],
  ] as const;

  it.each(forms)("%s: takes the Student and a reason", (_name, form) => {
    const checked = form.check({ studentId: ID, reason: "  Shared the account with others " });
    expect(checked.ok && checked.data).toEqual({
      studentId: ID,
      reason: "Shared the account with others",
    });
  });

  it.each(forms)("%s: refuses a missing, short, long, unknown or marked-up value", (_n, form) => {
    expect(form.check({ studentId: ID }).ok).toBe(false);
    expect(form.check({ studentId: ID, reason: "no" }).ok).toBe(false);
    expect(form.check({ studentId: ID, reason: "x".repeat(501) }).ok).toBe(false);
    expect(form.check({ studentId: ID, reason: "A good reason", extra: "1" }).ok).toBe(false);
    expect(form.check({ studentId: "1 OR 1=1", reason: "A good reason" }).ok).toBe(false);
    expect(form.check({ studentId: ID, reason: 12_345 }).ok).toBe(false);
    for (const reason of HOSTILE_STRINGS.filter((text) => text.includes("<")))
      expect(form.check({ studentId: ID, reason }).ok).toBe(false);
  });

  it("reactivates with only the Student", () => {
    expect(reactivateStudentForm.check({ studentId: ID }).ok).toBe(true);
    expect(reactivateStudentForm.check({ studentId: ID, reason: "x" }).ok).toBe(false);
  });
});

describe("giving extra mocks (story 188)", () => {
  const good = { studentId: ID, kind: "module", amount: "2", reason: "A recording failed" };

  it("takes the kind, a whole number as the field sends it, and a reason", () => {
    const checked = extraMocksForm.check(good);
    expect(checked.ok && checked.data).toEqual({ ...good, amount: 2 });
  });

  it.each([
    ["nought", { amount: "0" }],
    ["more than 100", { amount: "101" }],
    ["a fraction", { amount: "1.5" }],
    ["a word", { amount: "two" }],
    ["a number, not text", { amount: 2 }],
    ["an unknown kind", { kind: "speaking" }],
    ["no reason", { reason: " " }],
    ["a marked-up reason", { reason: "<b>why</b>" }],
    ["an unknown field", { extra: "1" }],
  ])("refuses %s", (_case, change) => {
    expect(extraMocksForm.check({ ...good, ...change }).ok).toBe(false);
  });
});
