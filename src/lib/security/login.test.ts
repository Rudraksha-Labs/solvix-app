import { loginAddress, needsLogin, studentSideAccess } from "./login";

describe("which addresses need a login", () => {
  it.each(["/", "/tests", "/results/3", "/settings/goal"])("%s does", (path) => {
    expect(needsLogin(path)).toBe(true);
  });

  it.each([
    "/signup",
    "/login",
    "/confirm-email",
    "/forgot-password",
    "/join-admin",
    "/api/health",
    "/admin",
    "/admin/students",
  ])("%s does not (admin addresses answer for themselves, ticket 08)", (path) => {
    expect(needsLogin(path)).toBe(false);
  });
});

describe("the log-in address for a page", () => {
  it.each([
    ["/", "/login"],
    ["/tests", "/login?next=%2Ftests"],
    ["//evil.example", "/login"],
    ["/login", "/login"],
  ])("for %s is %s", (path, address) => {
    expect(loginAddress(path)).toBe(address);
  });
});

describe("who may use the Student side (Students and Admins never share a screen)", () => {
  it.each([
    [null, "log-in"],
    [{ role: "student" }, "allowed"],
    [{ role: "admin" }, "admin-area"],
  ] as const)("%j: %s", (user, access) => {
    expect(studentSideAccess(user)).toBe(access);
  });
});
