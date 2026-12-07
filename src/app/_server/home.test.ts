import { apiAddress, homeFor } from "./home";

// Owner, 6 December 2026 (decision 150): an address with nothing at it sends a logged-in person
// home and anyone else to log in, instead of a "not found" page.
describe("where an address with nothing at it sends you", () => {
  it.each([
    ["nobody logged in", null, "/login"],
    ["a Student", { role: "student" } as const, "/"],
    ["an Admin", { role: "admin" } as const, "/admin"],
  ])("sends %s to %s", (_who, user, home) => {
    expect(homeFor(user)).toBe(home);
  });
});

// A program asked: an /api address with nothing at it still answers 404, never a redirect.
describe("an /api address", () => {
  it.each([
    ["/api/auth/sign-up/email", true],
    ["/api/nothing-here?x=1", true],
    ["/api", true],
    ["/apiary", false],
    ["/admin/api", false],
    ["/tests/nope", false],
    [null, false],
  ])("%s is an API address: %s", (path, api) => {
    expect(apiAddress(path)).toBe(api);
  });
});
