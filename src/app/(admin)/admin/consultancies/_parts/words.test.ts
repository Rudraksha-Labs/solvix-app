import { codeStateWords, linkStateWords, resultWords, studentsCsv } from "./words";

// Ticket 13: what the Consultancies pages say (stories 193 to 198; prototype: Admin,
// Consultancies): what each action did or why it was refused, the code's state and each link's
// state in words, and the Students' CSV.

describe("what an action did (stories 193 to 195 and 198)", () => {
  it.each([
    [
      "add",
      { ok: true, consultancy: { id: "x", name: "Himal", partnerCode: "HIMAL26" } },
      "Himal added. Its Partner Code HIMAL26 is on.",
    ],
    ["edit", { ok: true, name: "Himal" }, "Saved."],
    [
      "switch",
      { ok: true, active: true, partnerCode: "HIMAL26" },
      "HIMAL26 is on. Students can use it.",
    ],
    [
      "switch",
      { ok: true, active: false, partnerCode: "HIMAL26" },
      "HIMAL26 is off. New Students cannot use it; linked Students stay linked.",
    ],
  ] as const)("confirms %s in a toast", (action, result, text) => {
    expect(resultWords(action, result)).toEqual({ text, failed: false });
  });

  it.each([
    [{ ok: false, reason: "code-taken" }, "Another Consultancy already has this Partner Code."],
    [
      { ok: false, reason: "code-used" },
      "Students have used this code, so it cannot be changed. Switch it off and add the Consultancy again with a new code.",
    ],
    [{ ok: false, reason: "invalid" }, "Check the fields marked above."],
    [
      { ok: false, reason: "not-found" },
      "That Consultancy is no longer here. The list is up to date now.",
    ],
    [{ problem: "not-found" }, "That Consultancy is no longer here. The list is up to date now."],
  ] as const)("says why it was refused: %j", (result, text) => {
    expect(resultWords("edit", result)).toEqual({ text, failed: true });
  });
});

describe("states in words, never colour alone (DS-4)", () => {
  it("names the code's state", () => {
    expect(codeStateWords(true)).toEqual({ text: "Code on", kind: "ok" });
    expect(codeStateWords(false)).toEqual({ text: "Code off", kind: "off" });
  });

  it("names a link's state", () => {
    expect(linkStateWords("waiting")).toEqual({ text: "Waiting for approval", kind: "wait" });
    expect(linkStateWords("approved")).toEqual({ text: "Linked", kind: "ok" });
  });
});

describe("the Students' CSV (story 197)", () => {
  const sita = {
    id: "s-1",
    name: "Sita Gurung",
    email: "sita@example.com",
    state: "waiting",
    askedAt: new Date("2026-12-03T06:00:00Z"),
    joinedAt: new Date("2026-12-01T06:00:00Z"),
  } as const;

  it("has a head row and one row per Student, with dates in words", () => {
    expect(studentsCsv([sita], "HIMAL26")).toEqual([
      ["Name", "Email", "Partner Code", "Consultancy Link", "Code entered", "Joined Solvix"],
      [
        "Sita Gurung",
        "sita@example.com",
        "HIMAL26",
        "Waiting for approval",
        "3 Dec 2026",
        "1 Dec 2026",
      ],
    ]);
  });
});
