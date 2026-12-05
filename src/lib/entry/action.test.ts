import { redirect } from "next/navigation";
import { z } from "zod";

import { captured } from "@tests/support/captured-logger";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { defineAction, defineFormAction, defineGatedAction, defineGatedFormAction } from "./action";
import { SAFE_MESSAGES } from "./errors";
import { defineForm } from "./form";

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));

const ORIGIN = "http://localhost:3000";
const goalSchema = z.strictObject({
  band: z.coerce.number().min(4).max(9),
  note: z.string().max(50).optional(),
});
const setGoal = defineAction(goalSchema, (input) => Promise.resolve({ saved: input.band }));

beforeEach(() => {
  request.headers = new Headers({ origin: ORIGIN });
});

describe("defineAction", () => {
  it("runs the handler with the checked input", async () => {
    expect(await setGoal({ band: 7 })).toEqual({ ok: true, data: { saved: 7 } });
  });

  it("takes form data as well as a plain object", async () => {
    const data = new FormData();
    data.set("band", "6.5");
    expect(await setGoal(data)).toEqual({ ok: true, data: { saved: 6.5 } });
  });

  it("refuses a call from another origin", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    expect(await setGoal({ band: 7 })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  it.each([
    ["a wrong type", { band: "high" }],
    ["a missing field", {}],
    ["an unknown field", { band: 7, role: "admin" }],
    ["an over-long value", { band: 7, note: "a".repeat(51) }],
    ["no object at all", "band=7"],
  ])("refuses %s", async (_case, input) => {
    expect((await setGoal(input)).ok).toBe(false);
  });

  it.each(HOSTILE_STRINGS)("never repeats %j in a refusal or a log line", async (text) => {
    const result = await setGoal({ band: text, note: text });
    expect(JSON.stringify(result)).not.toContain(text);
    expect(captured.text()).not.toContain(text);
  });

  it("answers a thrown error with a short safe message, logged without its text", async () => {
    const failing = defineAction(goalSchema, () => Promise.reject(new Error("token=abc123")));
    expect(await failing({ band: 7 })).toEqual({
      ok: false,
      error: { code: "server_error", message: "Something went wrong. Please try again." },
    });
    expect(captured.text()).not.toContain("abc123");
    expect(captured.lines().at(-1)).toMatchObject({
      level: "ERROR",
      message: "server action failed",
      error: "Error",
    });
  });
});

describe("a redirect from the handler", () => {
  it("is passed on to Next.js, not turned into an error", async () => {
    const moving = defineAction(goalSchema, () => {
      redirect("/confirm-email");
    });
    const before = captured.lines().length;
    await expect(moving({ band: 7 })).rejects.toThrow("NEXT_REDIRECT");
    expect(captured.lines().slice(before)).toEqual([]);
  });
});

describe("defineFormAction", () => {
  it("checks the form data with the form's own schema, for useActionState", async () => {
    const action = defineFormAction(defineForm(goalSchema), (input) => Promise.resolve(input.band));
    const data = new FormData();
    data.set("band", "8");
    expect(await action(null, data)).toEqual({ ok: true, data: 8 });
    data.set("extra", "1");
    expect(await action(null, data)).toMatchObject({
      ok: false,
      error: { code: "unknown_fields" },
    });
  });
});

describe("an action with a gate (ticket 44)", () => {
  type Who = { readonly name: string };
  const asking: { who: Who | null } = { who: null };
  const gate = () =>
    Promise.resolve(asking.who === null ? { refused: "not-found" } : { who: asking.who });
  const action = defineGatedAction(goalSchema, gate, (input, _context, who: Who) =>
    Promise.resolve(`${who.name}:${String(input.band)}`),
  );

  beforeEach(() => {
    asking.who = null;
  });

  it("runs the handler for whoever the gate lets in, told who", async () => {
    asking.who = { name: "Asha" };
    expect(await action({ band: 7 })).toEqual({ ok: true, data: "Asha:7" });
  });

  it.each([
    ["good input", { band: 7 }],
    ["no input", {}],
    ["a wrong type", { band: "high" }],
    ["an unknown field", { band: 7, role: "admin" }],
  ])("gives a refused caller the same answer for %s, before reading it", async (_case, input) => {
    expect(await action(input)).toEqual({ ok: true, data: "not-found" });
  });

  it("checks the origin before the gate", async () => {
    request.headers = new Headers({ origin: "https://evil.example" });
    asking.who = { name: "Asha" };
    expect(await action({ band: 7 })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  it("answers a gate that fails with a short safe message", async () => {
    const broken = defineGatedFormAction(
      defineForm(goalSchema),
      () => Promise.reject(new Error("database password=hunter2")),
      () => Promise.resolve("never"),
    );
    expect(await broken(null, new FormData())).toEqual({
      ok: false,
      error: { code: "server_error", message: SAFE_MESSAGES.server_error },
    });
    expect(captured.text()).not.toContain("hunter2");
  });
});
