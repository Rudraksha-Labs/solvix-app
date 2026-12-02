import { z } from "zod";

import { parseParams, parseSearchParams } from "./search-params";

const testsFilter = z.strictObject({
  module: z.enum(["reading", "listening", "writing"]).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

describe("parseSearchParams", () => {
  it("reads a page's search parameters", () => {
    expect(parseSearchParams(testsFilter, { module: "reading", page: "2" })).toEqual({
      ok: true,
      data: { module: "reading", page: 2 },
    });
  });

  it("reads URLSearchParams and leaves out undefined values", () => {
    expect(parseSearchParams(testsFilter, new URLSearchParams("module=writing"))).toEqual({
      ok: true,
      data: { module: "writing", page: 1 },
    });
    expect(parseSearchParams(testsFilter, { module: undefined })).toEqual({
      ok: true,
      data: { page: 1 },
    });
  });

  it("refuses an unknown parameter, a wrong value and a repeated one", () => {
    expect(parseSearchParams(testsFilter, { utm: "x" })).toMatchObject({
      error: { code: "unknown_fields" },
    });
    expect(parseSearchParams(testsFilter, { module: "speaking" }).ok).toBe(false);
    expect(parseSearchParams(testsFilter, { page: ["1", "2"] }).ok).toBe(false);
    expect(parseSearchParams(testsFilter, { page: "1e9" }).ok).toBe(false);
  });
});

describe("parseParams", () => {
  const resultParams = z.strictObject({ id: z.uuid() });

  it("accepts a well-formed address parameter and refuses others", () => {
    const id = "6f1c2b4e-8a3d-4f5e-9b7c-1d2e3f4a5b6c";
    expect(parseParams(resultParams, { id })).toEqual({ ok: true, data: { id } });
    expect(parseParams(resultParams, { id: "1 OR 1=1" }).ok).toBe(false);
  });
});
