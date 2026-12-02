import { safeError } from "./errors";
import { errorResponse, statusOf } from "./respond";

describe("errorResponse", () => {
  it.each([
    ["invalid_input", 400],
    ["unknown_fields", 400],
    ["forbidden", 403],
    ["not_found", 404],
    ["too_large", 413],
    ["rate_limited", 429],
    ["server_error", 500],
  ] as const)("answers %s with %i and a short message", async (code, status) => {
    const response = errorResponse(code);
    expect(response.status).toBe(status);
    expect(statusOf(safeError(code))).toBe(status);
    expect(await response.json()).toEqual({ error: safeError(code) });
  });

  it("keeps the field messages of a refused input", async () => {
    const response = errorResponse(safeError("invalid_input", { band: "This is not valid." }));
    expect(await response.json()).toMatchObject({
      error: { fields: { band: "This is not valid." } },
    });
  });
});
