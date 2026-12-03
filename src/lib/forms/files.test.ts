import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { FILE_KINDS, FILE_RULES, uploadRequestSchema } from "./files";

/**
 * Ticket 16: what each kind of private file may be and how large (stories 164, 172 and 222; spec,
 * Security). The real content is checked on the server after the upload; this is what the
 * browser may ask for.
 */

const MB = 1024 * 1024;

describe("the kinds of private file and their limits", () => {
  it.each([
    ["image", ["image/png", "image/jpeg", "image/webp"], 2 * MB],
    ["audio", ["audio/mpeg", "audio/mp4"], 50 * MB],
    ["proof", ["image/png", "image/jpeg", "image/webp", "application/pdf"], 5 * MB],
    ["screenshot", ["image/png", "image/jpeg", "image/webp"], 5 * MB],
  ] as const)("%s takes %j up to its size", (kind, types, maxBytes) => {
    const rule = FILE_RULES[kind];
    expect(rule.maxBytes).toBe(maxBytes);
    expect(rule.formats.map((format) => format.contentType)).toEqual(types);
  });

  it("has exactly these four kinds", () => {
    expect([...FILE_KINDS]).toEqual(["image", "audio", "proof", "screenshot"]);
  });
});

describe("asking to upload", () => {
  const good = { kind: "proof", bytes: 1000, contentType: "application/pdf" };

  it("takes a kind, a size and a type the kind allows", () => {
    expect(uploadRequestSchema.safeParse(good).success).toBe(true);
    expect(
      uploadRequestSchema.safeParse({ kind: "audio", bytes: 50 * MB, contentType: "audio/mpeg" })
        .success,
    ).toBe(true);
  });

  it.each([
    ["a size over the kind's limit", { ...good, bytes: 5 * MB + 1 }],
    ["an empty file", { ...good, bytes: 0 }],
    ["a size that is not a whole number", { ...good, bytes: 10.5 }],
    ["a size as text", { ...good, bytes: "1000" }],
    ["a type the kind does not take", { ...good, kind: "screenshot" }],
    ["an unknown kind", { ...good, kind: "video" }],
    ["HTML", { ...good, contentType: "text/html" }],
    ["SVG", { kind: "image", bytes: 10, contentType: "image/svg+xml" }],
    ["a missing field", { kind: "proof", bytes: 10 }],
    ["an unknown field", { ...good, name: "proof.pdf" }],
    ["a very long type", { ...good, contentType: "a".repeat(5000) }],
  ])("refuses %s", (_case, input) => {
    expect(uploadRequestSchema.safeParse(input).success).toBe(false);
  });

  it.each(HOSTILE_STRINGS)("refuses an injection-shaped type: %s", (text) => {
    expect(uploadRequestSchema.safeParse({ ...good, contentType: text }).success).toBe(false);
    expect(uploadRequestSchema.safeParse({ ...good, kind: text }).success).toBe(false);
  });
});
