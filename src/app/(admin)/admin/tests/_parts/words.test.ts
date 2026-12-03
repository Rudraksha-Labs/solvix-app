import {
  bankHead,
  bankHref,
  countLine,
  KIND_WORDS,
  MODULE_WORDS,
  placeAndRest,
  reportHead,
  STATE_WORDS,
  whyHead,
  whyLine,
} from "./words";

// Ticket 17: the Question Bank's and the import's words.

describe("the Question Bank's words", () => {
  it("names states, Modules and Test Kinds as the glossary does", () => {
    expect(STATE_WORDS).toEqual({ draft: "Draft", published: "Published", hidden: "Hidden" });
    expect(MODULE_WORDS.speaking).toBe("Speaking");
    expect(KIND_WORDS).toEqual({ express: "Express Mock", module: "Module Mock" });
  });

  it("counts the published Tests and what is shown", () => {
    expect(bankHead(0)).toBe("No Tests published yet");
    expect(bankHead(1)).toBe("1 Test published");
    expect(bankHead(12)).toBe("12 Tests published");
    expect(countLine(3, 10)).toBe("3 of 10 shown");
  });

  it("keeps the other filters in the address when one changes, and drops one set to all", () => {
    expect(bankHref({}, {})).toBe("/admin/tests");
    expect(bankHref({ module: "reading" }, { state: "draft" })).toBe(
      "/admin/tests?state=draft&module=reading",
    );
    expect(bankHref({ module: "reading", kind: "express" }, { module: undefined })).toBe(
      "/admin/tests?kind=express",
    );
  });

  it("says why a Test cannot be published, at most four reasons then how many more", () => {
    expect(whyHead("draft")).toBe("Cannot be published yet:");
    expect(whyHead("hidden")).toBe("Hidden, and cannot be published again yet:");
    expect(whyLine(["a", "b"])).toBe("a; b.");
    expect(whyLine(["a", "b", "c", "d", "e", "f"])).toBe("a; b; c; d; and 2 more.");
  });

  it("splits a problem into its place and the rest, for a bold place", () => {
    expect(placeAndRest("Question 3: no accepted answer")).toEqual([
      "Question 3",
      ": no accepted answer",
    ]);
    expect(placeAndRest("this is not a readable zip file")).toEqual([
      "",
      "this is not a readable zip file",
    ]);
  });

  it("sums up an import", () => {
    expect(reportHead({ refusedWhole: "not a zip", tests: [] })).toBe("Nothing was imported");
    expect(reportHead({ refusedWhole: null, tests: [] })).toBe("No Test was found in the upload");
    expect(
      reportHead({
        refusedWhole: null,
        tests: [{ outcome: "accepted" }, { outcome: "draft" }, { outcome: "refused" }],
      }),
    ).toBe("1 Test accepted, 1 as a Draft, 1 refused");
  });
});
