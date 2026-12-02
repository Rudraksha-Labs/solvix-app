import { z } from "zod";

import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { captured } from "@tests/support/captured-logger";

import { DEFAULT_MAX_BODY_BYTES, defineRoute, noInput } from "./route";

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));

const ORIGIN = "http://localhost:3000";
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

const route = defineRoute(
  {
    params: z.strictObject({ id: z.string().regex(/^\d{1,9}$/) }),
    query: z.strictObject({ full: z.enum(["yes", "no"]).optional() }),
    body: z.strictObject({ note: z.string().max(100) }),
    maxBodyBytes: 200,
  },
  async (input, context) =>
    Promise.resolve(Response.json({ ...input, correlationId: context.correlationId })),
);

function post(
  body: string,
  init: { url?: string; headers?: Record<string, string> } = {},
): Request {
  return new Request(init.url ?? `${ORIGIN}/api/notes/7`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...init.headers },
    body,
  });
}

const params = (id: string): { params: Promise<unknown> } => ({ params: Promise.resolve({ id }) });

describe("defineRoute", () => {
  it("hands the handler the checked parameters, query and body", async () => {
    const response = await route(
      post('{"note":"hi"}', { url: `${ORIGIN}/api/notes/7?full=yes` }),
      params("7"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      params: { id: "7" },
      query: { full: "yes" },
      body: { note: "hi" },
    });
  });

  it("refuses a change from another origin with 403", async () => {
    const response = await route(
      post('{"note":"hi"}', { headers: { origin: "https://evil.example" } }),
      params("7"),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "forbidden", message: "This request is not allowed." },
    });
  });

  it("refuses a change with neither Origin nor a same-origin fetch", async () => {
    const request = new Request(`${ORIGIN}/api/notes/7`, { method: "DELETE" });
    expect((await route(request, params("7"))).status).toBe(403);
  });

  it.each([
    ["a wrong type", '{"note":5}'],
    ["a missing field", "{}"],
    ["an unknown field", '{"note":"hi","admin":true}'],
    ["an over-long value", JSON.stringify({ note: "a".repeat(101) })],
    ["broken JSON", '{"note":'],
  ])("refuses %s with 400", async (_case, body) => {
    expect((await route(post(body), params("7"))).status).toBe(400);
  });

  it("refuses a wrong address parameter or an unknown query parameter", async () => {
    expect((await route(post('{"note":"x"}'), params("7 OR 1=1"))).status).toBe(400);
    const unknown = post('{"note":"x"}', { url: `${ORIGIN}/api/notes/7?debug=1` });
    expect((await route(unknown, params("7"))).status).toBe(400);
  });

  it("refuses a body larger than the route allows with 413, by header or by size", async () => {
    const big = JSON.stringify({ note: "a".repeat(300) });
    expect((await route(post(big), params("7"))).status).toBe(413);
    const lying = post(big, { headers: { "content-length": "10" } });
    expect((await route(lying, params("7"))).status).toBe(413);
  });

  it.each(HOSTILE_STRINGS)("keeps %j as data and never repeats it in an error", async (text) => {
    const accepted = await route(post(JSON.stringify({ note: text })), params("7"));
    expect(await accepted.json()).toMatchObject({ body: { note: text } });
    const refused = await route(post(JSON.stringify({ note: text, [text]: 1 })), params("7"));
    expect(await refused.text()).not.toContain(text);
  });

  it("answers a thrown error with a short safe message and logs it without the message", async () => {
    const failing = defineRoute({ params: noInput, query: noInput, body: noInput }, () =>
      Promise.reject(new Error("secret detail: password=hunter2")),
    );
    const response = await failing(new Request(`${ORIGIN}/api/x`), { params: Promise.resolve({}) });
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("hunter2");
    expect(captured.text()).not.toContain("hunter2");
  });

  it("logs one line per request with the request's correlation id", async () => {
    const request = new Request(`${ORIGIN}/api/x`, {
      headers: { "x-correlation-id": CORRELATION_ID },
    });
    const ok = defineRoute({ params: noInput, query: noInput, body: noInput }, () =>
      Promise.resolve(new Response("ok")),
    );
    await ok(request, { params: Promise.resolve(undefined) });
    expect(captured.lines().at(-1)).toMatchObject({
      message: "request handled",
      correlation_id: CORRELATION_ID,
      method: "GET",
      path: "/api/x",
      status: 200,
    });
  });

  it("allows a 64 KB body by default", () => {
    expect(DEFAULT_MAX_BODY_BYTES).toBe(65_536);
  });
});
