import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import {
  confirmForm,
  fieldMessages,
  forgotForm,
  logInForm,
  PASSWORD_MIN_LENGTH,
  passwordRule,
  resetForm,
  safeNext,
  signUpForm,
} from "./accounts";

const GOOD = { name: "Sita Gurung", email: "Sita@Example.com ", password: "correct-horse-1" };

describe("the sign-up form (stories 1 and 7)", () => {
  it("takes a name, an email and a password, the email trimmed and in lower case", () => {
    expect(signUpForm.check(GOOD)).toEqual({
      ok: true,
      data: { name: "Sita Gurung", email: "sita@example.com", password: "correct-horse-1" },
    });
  });

  it.each([
    ["a missing name", { ...GOOD, name: "  " }],
    ["a missing email", { name: GOOD.name, password: GOOD.password }],
    ["an email that is not one", { ...GOOD, email: "sita.example.com" }],
    ["a password under 10 characters", { ...GOOD, password: "123456789" }],
    ["an over-long name", { ...GOOD, name: "a".repeat(101) }],
    ["an over-long email", { ...GOOD, email: `${"a".repeat(250)}@example.com` }],
    ["an over-long password", { ...GOOD, password: "a".repeat(129) }],
    ["a name of the wrong type", { ...GOOD, name: 42 }],
    ["a Partner Code (asked later, never on this form)", { ...GOOD, partnerCode: "NEPAL1" }],
    ["a role (never chosen from the browser)", { ...GOOD, role: "admin" }],
  ])("refuses %s", (_case, values) => {
    expect(signUpForm.check(values).ok).toBe(false);
  });

  it.each(HOSTILE_STRINGS.filter((text) => /[<>]/.test(text)))(
    "refuses markup in a name: %s",
    (name) => {
      expect(signUpForm.check({ ...GOOD, name }).ok).toBe(false);
    },
  );

  it.each(HOSTILE_STRINGS.filter((text) => !/[<>]/.test(text)))(
    "keeps any other name as plain text: %s",
    (name) => {
      expect(signUpForm.check({ ...GOOD, name })).toMatchObject({ ok: true, data: { name } });
    },
  );

  it.each(HOSTILE_STRINGS)("refuses %s as an email", (email) => {
    expect(signUpForm.check({ ...GOOD, email }).ok).toBe(false);
  });
});

describe("the messages shown beside the fields", () => {
  it("say what to do, one per field, in the order of the form", () => {
    expect(fieldMessages(signUpForm.schema, { name: "", email: "x", password: "short" })).toEqual({
      name: "Type your name.",
      email: "Type an email address, like you@example.com.",
      password: `Use at least ${String(PASSWORD_MIN_LENGTH)} characters.`,
    });
  });

  it("ask for a password on the log-in form", () => {
    expect(fieldMessages(logInForm.schema, { email: "sita@example.com", password: "" })).toEqual({
      password: "Type your password.",
    });
  });

  it("speak of the whole form when what was sent is not a form at all", () => {
    expect(Object.keys(fieldMessages(signUpForm.schema, "name=Sita"))).toEqual(["form"]);
  });

  it("are empty when everything is right", () => {
    expect(fieldMessages(signUpForm.schema, GOOD)).toEqual({});
  });
});

describe("the password rule, shown as the password is typed (story 7)", () => {
  it.each([
    [0, false, "At least 10 characters", 0],
    [1, false, "9 more to reach 10 characters", 10],
    [7, false, "3 more to reach 10 characters", 70],
    [9, false, "1 more to reach 10 characters", 90],
    [10, true, "10 characters or more: good", 100],
    [40, true, "10 characters or more: good", 100],
  ])("with %i characters: met %s, %j, filled %i%%", (length, met, text, filled) => {
    expect(passwordRule(length)).toEqual({ met, text, filled });
  });
});

describe("the log-in form (story 9)", () => {
  it("takes an email, a password and where to go next", () => {
    expect(
      logInForm.check({ email: "SITA@example.com", password: "x", next: "/tests" }),
    ).toMatchObject({ ok: true, data: { email: "sita@example.com", next: "/tests" } });
  });

  it.each([
    ["an unknown field", { email: "sita@example.com", password: "x", remember: "no" }],
    [
      "an over-long next",
      { email: "sita@example.com", password: "x", next: `/${"a".repeat(600)}` },
    ],
  ])("refuses %s", (_case, values) => {
    expect(logInForm.check(values).ok).toBe(false);
  });
});

describe("the confirmation code (story 5)", () => {
  it.each(["042917", " 042917 ", "042 917"])("takes 6 digits: %j", (code) => {
    expect(confirmForm.check({ code })).toEqual({ ok: true, data: { code: "042917" } });
  });

  it.each(["", "12345", "1234567", "abcdef", "12345a", ...HOSTILE_STRINGS])(
    "refuses %j",
    (code) => {
      expect(confirmForm.check({ code }).ok).toBe(false);
    },
  );
});

describe("where to go after logging in", () => {
  it.each([
    ["/", "/"],
    ["/tests", "/tests"],
    ["/results/3?tab=writing", "/results/3?tab=writing"],
    [undefined, "/"],
    ["", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example/", "/"],
    ["javascript:alert(1)", "/"],
    ["tests", "/"],
    ["/login", "/"],
    ["/signup?x=1", "/"],
    ["/forgot-password", "/"],
    ["/join-admin", "/"],
    ["/ tests", "/"],
  ])("goes to %j as %j", (next, expected) => {
    expect(safeNext(next)).toBe(expected);
  });
});

describe("the forgot password forms (story 12)", () => {
  it("asks only for the email, trimmed and in lower case", () => {
    expect(forgotForm.check({ email: " Sita@Example.com" })).toEqual({
      ok: true,
      data: { email: "sita@example.com" },
    });
  });

  it.each<[string, Record<string, unknown>]>([
    ["no email", {}],
    ["an email that is not one", { email: "sita" }],
    ["an unknown field", { email: "sita@example.com", next: "/" }],
    ...HOSTILE_STRINGS.map((hostile): [string, Record<string, unknown>] => [
      `the email ${hostile}`,
      { email: hostile },
    ]),
  ])("refuses %s", (_case, input) => {
    expect(forgotForm.check(input).ok).toBe(false);
  });

  it("takes the code, spaces dropped, and a new password of at least 10 characters", () => {
    expect(resetForm.check({ code: "305 118", password: "brand-new-horse-2" })).toEqual({
      ok: true,
      data: { code: "305118", password: "brand-new-horse-2" },
    });
  });

  it.each([
    ["a short password", { code: "305118", password: "short" }],
    ["an over-long password", { code: "305118", password: "a".repeat(129) }],
    ["a code that is not 6 digits", { code: "30511", password: "brand-new-horse-2" }],
    [
      "an email (it is not asked here)",
      { code: "305118", password: "x".repeat(10), email: "a@b.c" },
    ],
  ])("refuses %s, saying which field", (_case, input) => {
    expect(resetForm.check(input).ok).toBe(false);
    expect(Object.keys(fieldMessages(resetForm.schema, input)).length).toBeGreaterThan(0);
  });
});

describe("the sign-up form asks for nothing else (story 1, decision 120)", () => {
  it("has only the name, email and password: no Partner Code", () => {
    expect(Object.keys(signUpForm.schema.shape).sort()).toEqual(["email", "name", "password"]);
  });

  it("refuses a Partner Code sent with it", () => {
    const values = { name: "Sita", email: "sita@example.com", password: "correct-horse-1" };
    expect(signUpForm.check(values).ok).toBe(true);
    expect(signUpForm.check({ ...values, partnerCode: "HIMAL26" }).ok).toBe(false);
  });
});
