import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { fieldMessages } from "./accounts";
import {
  addConsultancyForm,
  approveLinkForm,
  codeSwitchForm,
  consultancyIdForm,
  editConsultancyForm,
  partnerCodeEntry,
  partnerCodeField,
  rejectLinkForm,
  suggestPartnerCode,
} from "./consultancies";

// Ticket 13: the forms of Consultancies and Partner Codes (stories 4, 193 to 195 and 198). One
// schema each, used by the page and again on the server (ADR 0010).

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

const consultancy = {
  name: "Himal Education",
  contactPerson: "Ram Thapa",
  phone: "+977 980-1234567",
  email: "ram@himal.example",
  note: "",
  partnerCode: "himal26",
};

describe("a Partner Code (story 194)", () => {
  it.each(["HIMAL26", "abc123", "A1B2C3D4E5F6"])("takes %s, kept in capitals", (typed) => {
    const parsed = partnerCodeField.safeParse(typed);
    expect(parsed.success && parsed.data).toBe(typed.toUpperCase());
  });

  it("trims what was typed around it", () => {
    expect(partnerCodeField.parse("  himal26 ")).toBe("HIMAL26");
  });

  it.each([
    ["too short", "ABC12"],
    ["too long", "ABCDEFGHIJK12"],
    ["a space inside", "HIM AL26"],
    ["a dash", "HIMAL-26"],
    ["a letter outside A to Z", "HIMÄL26"],
    ["empty", ""],
  ])("refuses a code %s", (_case, typed) => {
    expect(partnerCodeField.safeParse(typed).success).toBe(false);
  });

  it.each(HOSTILE_STRINGS)("refuses %s", (typed) => {
    expect(partnerCodeField.safeParse(typed).success).toBe(false);
  });

  it("says what a code must be", () => {
    const parsed = partnerCodeField.safeParse("x");
    expect(parsed.error?.issues[0]?.message).toBe(
      "A Partner Code is 6 to 12 letters and digits, with no spaces.",
    );
  });
});

describe("suggesting a Partner Code (story 194)", () => {
  it("takes the name's first letters and the year's last two digits", () => {
    expect(suggestPartnerCode("Himal Education", 2026)).toBe("HIMAL26");
    expect(suggestPartnerCode("Lakeview Study Abroad", 2026)).toBe("LAKEVIEW26");
  });

  it("adds the next word's letters when the first is short", () => {
    expect(suggestPartnerCode("Om Study Centre", 2027)).toBe("OMSTUD27");
  });

  it("leaves out anything that is not a letter or a digit", () => {
    expect(suggestPartnerCode("<b>Ace's</b> & Co.", 2026)).toBe("BACESB26");
  });

  it("pads a very short name so the code is long enough", () => {
    expect(suggestPartnerCode("Q", 2026)).toBe("QXXX26");
  });

  it("suggests nothing for a name with no letters", () => {
    expect(suggestPartnerCode(" -- ", 2026)).toBe("");
  });

  it("always suggests a code the form takes", () => {
    ["Himal Education", "Om", "Lakeview Study Abroad Kathmandu", "A B C"].forEach((name) => {
      expect(partnerCodeField.safeParse(suggestPartnerCode(name, 2026)).success).toBe(true);
    });
  });
});

describe("adding a Consultancy (story 193)", () => {
  it("takes the name, contact person, phone, email, note and code", () => {
    expect(addConsultancyForm.check(consultancy)).toEqual({
      ok: true,
      data: { ...consultancy, partnerCode: "HIMAL26", note: "" },
    });
  });

  it("lets the phone, email and note be empty", () => {
    const parsed = addConsultancyForm.check({ ...consultancy, phone: "", email: "", note: "" });
    expect(parsed.ok).toBe(true);
  });

  it.each([
    ["no name", { name: " " }, "name"],
    ["no contact person", { contactPerson: "" }, "contactPerson"],
    ["a phone with letters", { phone: "call me" }, "phone"],
    ["an email that is not one", { email: "ram at himal" }, "email"],
    ["an over-long name", { name: "x".repeat(121) }, "name"],
    ["an over-long note", { note: "x".repeat(1001) }, "note"],
    ["markup in the name", { name: "<b>Himal</b>" }, "name"],
    ["a wrong code", { partnerCode: "HI" }, "partnerCode"],
  ])("refuses %s", (_case, change, field) => {
    const parsed = addConsultancyForm.check({ ...consultancy, ...change });
    expect(parsed.ok).toBe(false);
    expect(parsed.ok ? null : parsed.error.fields).toHaveProperty(field);
  });

  it("refuses an unknown field and wrong types", () => {
    expect(addConsultancyForm.check({ ...consultancy, active: false }).ok).toBe(false);
    expect(addConsultancyForm.check({ ...consultancy, name: 42 }).ok).toBe(false);
    expect(addConsultancyForm.check({ name: "Himal" }).ok).toBe(false);
  });

  it("keeps a note with SQL- or script-shaped text as plain text", () => {
    HOSTILE_STRINGS.forEach((note) => {
      const parsed = addConsultancyForm.check({ ...consultancy, note });
      expect(parsed.ok && parsed.data.note).toBe(note);
    });
  });
});

describe("editing a Consultancy (story 198)", () => {
  it("takes the details and the id; the code may be left out", () => {
    const details = {
      name: consultancy.name,
      contactPerson: consultancy.contactPerson,
      phone: consultancy.phone,
      email: consultancy.email,
      note: consultancy.note,
    };
    expect(editConsultancyForm.check({ ...details, consultancyId: ID }).ok).toBe(true);
    expect(editConsultancyForm.check({ ...consultancy, consultancyId: ID }).ok).toBe(true);
  });

  it("refuses an id that is not one", () => {
    expect(editConsultancyForm.check({ ...consultancy, consultancyId: "1 OR 1=1" }).ok).toBe(false);
  });
});

describe("switching a code and naming a Consultancy (story 195)", () => {
  it("takes on or off for one Consultancy", () => {
    expect(codeSwitchForm.check({ consultancyId: ID, active: "on" })).toEqual({
      ok: true,
      data: { consultancyId: ID, active: "on" },
    });
    expect(codeSwitchForm.check({ consultancyId: ID, active: "off" })).toEqual({
      ok: true,
      data: { consultancyId: ID, active: "off" },
    });
    expect(codeSwitchForm.check({ consultancyId: ID, active: "maybe" }).ok).toBe(false);
  });

  it("names one Consultancy by its id", () => {
    expect(consultancyIdForm.check({ consultancyId: ID }).ok).toBe(true);
    expect(consultancyIdForm.check({ consultancyId: "x" }).ok).toBe(false);
  });
});

describe("a Student entering a Partner Code (story 4)", () => {
  it("takes what was typed, any case, as the code in capitals", () => {
    expect(partnerCodeEntry.check({ code: " himal26" })).toEqual({
      ok: true,
      data: { code: "HIMAL26" },
    });
  });

  it("asks for the code when nothing was typed", () => {
    expect(partnerCodeEntry.check({ code: "  " }).ok).toBe(false);
    expect(fieldMessages(partnerCodeEntry.schema, { code: "" })).toEqual({
      code: "Type the code, or skip for now.",
    });
  });

  it("takes a code of the wrong shape, so that it is answered as unknown, not as a rule", () => {
    expect(partnerCodeEntry.check({ code: "ab" })).toEqual({ ok: true, data: { code: "AB" } });
    expect(partnerCodeEntry.check({ code: "x".repeat(41) }).ok).toBe(false);
  });

  it("refuses an unknown field", () => {
    expect(partnerCodeEntry.check({ code: "HIMAL26", studentId: ID }).ok).toBe(false);
  });
});

describe("deciding a Consultancy Link (stories 200 and 201)", () => {
  it("approves one link by its id, and nothing else", () => {
    expect(approveLinkForm.check({ linkId: ID })).toEqual({ ok: true, data: { linkId: ID } });
    expect(approveLinkForm.check({ linkId: "x" }).ok).toBe(false);
    expect(approveLinkForm.check({ linkId: ID, trial: "no" }).ok).toBe(false);
    expect(approveLinkForm.check({}).ok).toBe(false);
  });

  it("rejects with a trimmed reason of 5 to 500 characters, new lines allowed", () => {
    const reason = "  The Consultancy did not recognise you.\nAsk them, then try again.  ";
    expect(rejectLinkForm.check({ linkId: ID, reason })).toEqual({
      ok: true,
      data: { linkId: ID, reason: reason.trim() },
    });
    expect(fieldMessages(rejectLinkForm.schema, { linkId: ID, reason: " no " })).toEqual({
      reason: "Write a reason. The Student reads it.",
    });
    expect(fieldMessages(rejectLinkForm.schema, { linkId: ID, reason: "a".repeat(501) })).toEqual({
      reason: "Use at most 500 characters.",
    });
  });

  it("refuses markup, control characters, wrong types and unknown fields", () => {
    expect(rejectLinkForm.check({ linkId: ID, reason: "<b>Not known</b>" }).ok).toBe(false);
    expect(rejectLinkForm.check({ linkId: ID, reason: "Not known\u0000 here" }).ok).toBe(false);
    expect(rejectLinkForm.check({ linkId: ID, reason: 12345 }).ok).toBe(false);
    expect(rejectLinkForm.check({ linkId: ID, reason: "Not known", extra: "x" }).ok).toBe(false);
  });

  it("keeps injection-shaped reasons without markup as plain text", () => {
    const plain = HOSTILE_STRINGS.filter((text) => !/[<>]/.test(text) && text.trim().length >= 5);
    for (const reason of plain.filter((text) => text.length <= 500)) {
      expect(rejectLinkForm.check({ linkId: ID, reason }).ok).toBe(true);
    }
  });
});
