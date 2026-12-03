import { randomUUID } from "node:crypto";

import { captured } from "@tests/support/captured-logger";
import type { AccountUser } from "@/modules/accounts";

import { chooseTheme } from "./theme-actions";

// Ticket 12, story 22: the theme a Student chooses is kept on their account, so it is applied on
// every device; before login (and for an Admin) it is kept in this browser only.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
type Request = {
  headers: Headers;
  user: AccountUser | null;
  cookies: Map<string, string>;
  kept: { id: string; input: unknown }[];
};
const request = vi.hoisted((): Request => ({
  headers: new Headers(),
  user: null,
  cookies: new Map(),
  kept: [],
}));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(request.headers),
  cookies: () =>
    Promise.resolve({
      set: (name: string, value: string) => request.cookies.set(name, value),
      get: (name: string) => {
        const value = request.cookies.get(name);
        return value === undefined ? undefined : { value };
      },
    }),
}));
vi.mock("./_server/accounts", () => ({ currentUser: () => Promise.resolve(request.user) }));
vi.mock("@/lib/db", () => ({ getDatabase: () => ({}) }));
vi.mock("@/modules/accounts", () => ({
  saveTheme: (_db: unknown, id: string, input: unknown) => {
    request.kept.push({ id, input });
    return Promise.resolve({ ok: true });
  },
}));

const ORIGIN = "http://localhost:3000";

function someone(role: AccountUser["role"]): AccountUser {
  return { id: randomUUID(), name: "Sita", email: "s@example.com", role, confirmed: true };
}

beforeEach(() => {
  request.headers = new Headers({ origin: ORIGIN });
  request.user = null;
  request.cookies.clear();
  request.kept = [];
});

describe("choosing the theme", () => {
  it("keeps a Student's choice on their account and in this browser", async () => {
    const student = someone("student");
    request.user = student;
    expect(await chooseTheme({ theme: "dark" })).toEqual({ ok: true, data: { theme: "dark" } });
    expect(request.kept).toEqual([{ id: student.id, input: { theme: "dark" } }]);
    expect(request.cookies.get("solvix_theme")).toBe("dark");
    expect(captured.text()).toContain("theme chosen");
  });

  it("keeps a visitor's or an Admin's choice in this browser only", async () => {
    expect(await chooseTheme({ theme: "light" })).toMatchObject({ ok: true });
    request.user = someone("admin");
    expect(await chooseTheme({ theme: "dark" })).toMatchObject({ ok: true });
    expect(request.kept).toEqual([]);
    expect(request.cookies.get("solvix_theme")).toBe("dark");
  });

  it.each([
    ["a theme that is not one", { theme: "blue" }],
    ["an unknown field", { theme: "dark", animations: false }],
    ["a missing field", {}],
    ["hostile text", { theme: "<script>alert(1)</script>" }],
  ])("refuses %s", async (_case, input) => {
    request.user = someone("student");
    expect(await chooseTheme(input)).toMatchObject({ ok: false });
    expect(request.kept).toEqual([]);
  });

  it("refuses another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await chooseTheme({ theme: "dark" })).toMatchObject({ ok: false });
  });
});
