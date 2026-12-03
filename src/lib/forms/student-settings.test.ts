import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  appearanceInput,
  emailsInput,
  GOAL_BANDS,
  goalForm,
  goalShown,
  nameForm,
  passwordForm,
  sectionOf,
  SETTINGS_SECTIONS,
} from "./student-settings";

// Ticket 12: the Student's Settings forms. One schema each, used by the page and again on the
// server (ADR 0010). Today is 3 December 2026 in Kathmandu.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T06:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the sections (story 277, decision 139)", () => {
  it("are profile, password, Goal, Consultancy, Tier, appearance, emails and account, in order", () => {
    expect(SETTINGS_SECTIONS.map((section) => section.label)).toEqual([
      "Profile",
      "Password",
      "Goal",
      "Consultancy",
      "Tier",
      "Appearance",
      "Emails",
      "Account",
    ]);
  });

  it("are found by their address, and nothing else is", () => {
    expect(sectionOf(undefined)).toEqual({ id: "profile", named: false });
    expect(sectionOf(["goal"])).toEqual({ id: "goal", named: true });
    expect(sectionOf(["nope"])).toBeNull();
    expect(sectionOf(["goal", "more"])).toBeNull();
    expect(sectionOf(["__proto__"])).toBeNull();
  });
});

describe("the name (story 16)", () => {
  it("takes a name, trimmed", () => {
    expect(nameForm.check({ name: "  Sita Rai " })).toEqual({
      ok: true,
      data: { name: "Sita Rai" },
    });
  });

  const refusedNames: readonly (readonly [string, unknown])[] = [
    ["an empty name", { name: "  " }],
    ["an over-long name", { name: "a".repeat(101) }],
    ["a wrong type", { name: 5 }],
    ["an email (never changed here)", { name: "Sita", email: "x@example.com" }],
    ...HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)).map(
      (text) => [text, { name: text }] as const,
    ),
  ];

  it.each(refusedNames)("refuses %s", (_case, values) => {
    expect(nameForm.check(values).ok).toBe(false);
  });
});

describe("the password (story 17)", () => {
  const good = { currentPassword: "old-password-1", newPassword: "new-password-1" };

  it("takes the current password and a new one of 10 characters or more", () => {
    expect(passwordForm.check(good)).toEqual({ ok: true, data: good });
  });

  it.each([
    ["no current password", { ...good, currentPassword: "" }],
    ["a short new password", { ...good, newPassword: "short" }],
    ["an over-long new password", { ...good, newPassword: "a".repeat(129) }],
    ["an unknown field", { ...good, revokeOtherSessions: false }],
  ])("refuses %s", (_case, values) => {
    expect(passwordForm.check(values).ok).toBe(false);
  });
});

describe("the Goal (story 18)", () => {
  it("offers half bands", () => {
    expect(GOAL_BANDS).toEqual(["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"]);
  });

  it("takes a target band and a future exam date", () => {
    expect(goalForm.check({ targetBand: "7.5", examDate: "2027-01-24" })).toEqual({
      ok: true,
      data: { targetBand: 7.5, examDate: "2027-01-24" },
    });
  });

  it("may be left empty, either part", () => {
    expect(goalForm.check({ targetBand: "", examDate: "" })).toEqual({
      ok: true,
      data: { targetBand: null, examDate: null },
    });
  });

  const refusedGoals: readonly (readonly [string, unknown, string])[] = [
    ["a band that is not a half band", { targetBand: "7.3", examDate: "" }, "targetBand"],
    ["a band over 9", { targetBand: "9.5", examDate: "" }, "targetBand"],
    ["a number, not the band's text", { targetBand: 7, examDate: "" }, "targetBand"],
    ["today (not in the future)", { targetBand: "", examDate: "2026-12-03" }, "examDate"],
    ["a past date", { targetBand: "", examDate: "2026-01-01" }, "examDate"],
    ["a day that does not exist", { targetBand: "", examDate: "2027-02-30" }, "examDate"],
    ["a date in another shape", { targetBand: "", examDate: "24/01/2027" }, "examDate"],
    ["a date more than three years away", { targetBand: "", examDate: "2029-12-04" }, "examDate"],
    ["an over-long date", { targetBand: "", examDate: "2027-01-24".repeat(20) }, "examDate"],
    ["an unknown field", { targetBand: "", examDate: "", daysLeft: 3 }, ""],
    ...HOSTILE_STRINGS.map(
      (text) => [text, { targetBand: text, examDate: text }, "targetBand"] as const,
    ),
  ];

  it.each(refusedGoals)("refuses %s", (_case, values, field) => {
    const checked = goalForm.check(values);
    expect(checked.ok).toBe(false);
    if (!checked.ok && field !== "") expect(checked.error.fields?.[field]).toBeDefined();
  });

  it("is shown back as the form's values", () => {
    expect(goalShown({ targetBand: 7, examDate: "2027-01-24" })).toEqual({
      targetBand: "7.0",
      examDate: "2027-01-24",
    });
    expect(goalShown({ targetBand: null, examDate: null })).toEqual({
      targetBand: "",
      examDate: "",
    });
  });
});

describe("appearance and emails (stories 22 and 23)", () => {
  it("take a switch's state", () => {
    expect(appearanceInput.safeParse({ animations: false }).success).toBe(true);
    expect(emailsInput.safeParse({ newTests: true }).success).toBe(true);
  });

  it.each([
    [appearanceInput, { animations: "off" }],
    [appearanceInput, { animations: true, theme: "dark" }],
    [emailsInput, { newTests: "yes" }],
    [emailsInput, { newTests: true, marking: false }],
    [emailsInput, {}],
  ])("refuses a wrong type, a missing or an unknown field", (schema, values) => {
    expect(schema.safeParse(values).success).toBe(false);
  });
});
