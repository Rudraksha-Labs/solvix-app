import { z } from "zod";

import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { entriesToObject, parseStrict } from "./parse";

const NAME_MAX = 40;
const signUp = z.strictObject({
  name: z.string().min(1).max(NAME_MAX),
  age: z.number().int().min(16).max(99),
  code: z
    .string()
    .regex(/^[A-Z0-9]{6}$/)
    .optional(),
});

describe("parseStrict", () => {
  it("gives back the checked value", () => {
    expect(parseStrict(signUp, { name: "Sita", age: 20 })).toEqual({
      ok: true,
      data: { name: "Sita", age: 20 },
    });
  });

  it("refuses a wrong type, naming the field with a fixed message", () => {
    expect(parseStrict(signUp, { name: "Sita", age: "20" })).toEqual({
      ok: false,
      error: {
        code: "invalid_input",
        message: "Some of what was sent is not valid.",
        fields: { age: "This is missing or of the wrong type." },
      },
    });
  });

  it("refuses a missing field", () => {
    const result = parseStrict(signUp, { name: "Sita" });
    expect(result.ok ? null : result.error.fields).toEqual({
      age: "This is missing or of the wrong type.",
    });
  });

  it("refuses an unknown field as a whole, without naming it", () => {
    const result = parseStrict(signUp, { name: "Sita", age: 20, isAdmin: true });
    expect(result).toEqual({
      ok: false,
      error: { code: "unknown_fields", message: "The request has fields that are not allowed." },
    });
    expect(JSON.stringify(result)).not.toContain("isAdmin");
  });

  it("refuses an over-long value", () => {
    const result = parseStrict(signUp, { name: "a".repeat(NAME_MAX + 1), age: 20 });
    expect(result.ok ? null : result.error.fields).toEqual({
      name: "This is too long or too large.",
    });
  });

  it("refuses a value that is too small or in the wrong format", () => {
    const result = parseStrict(signUp, { name: "", age: 20, code: "abc" });
    expect(result.ok ? null : result.error.fields).toEqual({
      name: "This is too short or too small.",
      code: "This is not in the right format.",
    });
  });

  it.each(HOSTILE_STRINGS)("refuses %j where a format is set, and never repeats it", (text) => {
    const result = parseStrict(signUp, { name: "Sita", age: 20, code: text });
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(text);
  });

  it.each(HOSTILE_STRINGS)("keeps %j as plain text where free text is allowed", (text) => {
    expect(parseStrict(signUp, { name: text.slice(0, NAME_MAX), age: 20 })).toEqual({
      ok: true,
      data: { name: text.slice(0, NAME_MAX), age: 20 },
    });
  });

  it("refuses input that is not an object", () => {
    expect(parseStrict(signUp, "name=Sita").ok).toBe(false);
    expect(parseStrict(signUp, null).ok).toBe(false);
  });

  it("does not name a field the sender chose", () => {
    const tags = z.strictObject({ tags: z.record(z.string(), z.number()) });
    const result = parseStrict(tags, { tags: { "<b>x</b>": "1" } });
    expect(result.ok ? null : result.error.fields).toEqual({
      form: "This is missing or of the wrong type.",
    });
  });

  it("gives an unexpected problem a general message", () => {
    const pair = z.strictObject({ value: z.union([z.literal(1), z.literal(2)]) });
    expect(parseStrict(pair, { value: 3 })).toMatchObject({
      error: { code: "invalid_input" },
    });
    const custom = z.strictObject({ value: z.string().refine((text) => text === "ok") });
    expect(parseStrict(custom, { value: "no" })).toMatchObject({
      error: { fields: { value: "This is not valid." } },
    });
  });

  it("refuses to work with a schema that lets unknown fields through", () => {
    const loose = z.strictObject({ name: z.string() }).catchall(z.string());
    expect(() => parseStrict(loose, { name: "x" })).toThrow(TypeError);
  });
});

describe("entriesToObject", () => {
  it("keeps a value sent once and lists a value sent more than once", () => {
    const entries: [string, string][] = [
      ["module", "reading"],
      ["tag", "a"],
      ["tag", "b"],
      ["tag", "c"],
    ];
    expect(entriesToObject(entries)).toEqual({ module: "reading", tag: ["a", "b", "c"] });
  });

  it("leaves out the fields React adds to a form with a server action", () => {
    const data = new FormData();
    data.set("$ACTION_ID_7f3a", "");
    data.set("$ACTION_REF_1", "");
    data.set("$ACTION_1:0", "{}");
    data.set("$ACTION_KEY", "k");
    data.set("code", "123456");
    expect(entriesToObject(data.entries())).toEqual({ code: "123456" });
  });

  it("does not let a name change the object's prototype", () => {
    const result = entriesToObject([["__proto__", "x"]]);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    expect(Object.keys(result)).toEqual(["__proto__"]);
  });
});
