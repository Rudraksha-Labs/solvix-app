import { z } from "zod";

import { deleteCookie, readCookie, secureCookieOptions, setSecureCookie } from "./cookies";

const jar = vi.hoisted(() => new Map<string, { value: string; options: unknown }>());
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => jar.get(name),
      set: (name: string, value: string, options: unknown) => jar.set(name, { value, options }),
      delete: (name: string) => jar.delete(name),
    }),
}));

beforeEach(() => {
  jar.clear();
});

describe("cookies", () => {
  it("are always secure, HTTP-only and same-site", async () => {
    await setSecureCookie("theme", "dark", 3600);
    expect(jar.get("theme")).toEqual({
      value: "dark",
      options: { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 3600 },
    });
    expect(secureCookieOptions(60, "strict")).toMatchObject({ sameSite: "strict", secure: true });
  });

  it("are read back through a schema; a wrong or missing one is none", async () => {
    const theme = z.enum(["light", "dark"]);
    await setSecureCookie("theme", "dark", 60);
    expect(await readCookie("theme", theme)).toBe("dark");
    await setSecureCookie("theme", "<script>", 60);
    expect(await readCookie("theme", theme)).toBeNull();
    await deleteCookie("theme");
    expect(await readCookie("theme", theme)).toBeNull();
  });
});
