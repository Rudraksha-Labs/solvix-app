import { z } from "zod";

import { captured } from "@tests/support/captured-logger";

import { noInput } from "./route";
import { defineUploadRoute, readBodyUpTo } from "./upload";

// Ticket 17: the upload helper. The guard is asked before anything is read; the body is a stream
// cut the moment it passes its limit; another origin is refused; failures are safe and logged.

vi.mock("@/lib/logger/shared", () => import("@tests/support/captured-logger"));

const ORIGIN = "http://localhost:3000";
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";

function streamOf(pieces: readonly Uint8Array[]): {
  stream: ReadableStream<Uint8Array>;
  pulled: () => number;
} {
  let index = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull: (controller) => {
        const piece = pieces[index];
        index += 1;
        if (piece === undefined) controller.close();
        else controller.enqueue(piece);
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, pulled: () => index };
}

function post(
  body: BodyInit,
  headers: Record<string, string> = {},
  url = `${ORIGIN}/api/admin/uploads/x?name=a`,
): Request {
  const init: RequestInit & { duplex: "half" } = {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/zip", ...headers },
    body,
    duplex: "half",
  };
  return new Request(url, init);
}

describe("readBodyUpTo", () => {
  it("reads a body within its limit", async () => {
    expect(await readBodyUpTo(post(new Uint8Array([1, 2, 3])), 3)).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it("stops reading the moment the body passes its limit", async () => {
    const { stream, pulled } = streamOf(Array.from({ length: 50 }, () => new Uint8Array(10)));
    expect(await readBodyUpTo(post(stream), 25)).toBeNull();
    expect(pulled()).toBeLessThan(10);
  });

  it("refuses a body whose stated length is too long without reading it", async () => {
    const { stream, pulled } = streamOf([new Uint8Array(1)]);
    expect(await readBodyUpTo(post(stream, { "content-length": "26" }), 25)).toBeNull();
    expect(pulled()).toBeLessThanOrEqual(1);
  });

  it("reads an empty body as no bytes", async () => {
    const request = new Request(`${ORIGIN}/x`, { method: "POST" });
    expect(await readBodyUpTo(request, 5)).toEqual(new Uint8Array());
  });
});

describe("defineUploadRoute", () => {
  const who = { allowed: true };
  const handler = vi.fn((input: { body: Uint8Array; query: { name: string }; actor: string }) =>
    Promise.resolve(
      Response.json({ size: input.body.byteLength, name: input.query.name, actor: input.actor }),
    ),
  );
  const route = defineUploadRoute(
    {
      params: noInput,
      query: z.strictObject({ name: z.string().max(5) }),
      maxBodyBytes: 10,
      contentTypes: ["application/zip"],
      allowed: () => Promise.resolve(who.allowed ? "admin" : null),
    },
    handler,
  );
  const call = (request: Request) => route(request, { params: Promise.resolve(undefined) });

  beforeEach(() => {
    who.allowed = true;
    handler.mockClear();
  });

  it("hands the handler the body, the query and who is uploading", async () => {
    const response = await call(
      post(new Uint8Array(4), { "content-type": "application/zip; x=y" }),
    );
    expect(await response.json()).toEqual({ size: 4, name: "a", actor: "admin" });
  });

  it("answers anyone not allowed with not found before reading the body", async () => {
    who.allowed = false;
    const { stream, pulled } = streamOf([new Uint8Array(1)]);
    expect((await call(post(stream))).status).toBe(404);
    expect(pulled()).toBe(0);
    expect(handler).not.toHaveBeenCalled();
  });

  it("answers one upload too many with 429 before reading the body", async () => {
    const counted: string[] = [];
    const limited = defineUploadRoute(
      {
        params: noInput,
        query: z.strictObject({ name: z.string().max(5) }),
        maxBodyBytes: 10,
        contentTypes: ["application/zip"],
        allowed: () => Promise.resolve("admin"),
        tooMany: (actor) => {
          counted.push(actor);
          return Promise.resolve(counted.length > 1);
        },
      },
      handler,
    );
    const send = (request: Request) => limited(request, { params: Promise.resolve(undefined) });
    expect((await send(post(new Uint8Array(1)))).status).toBe(200);
    const body = streamOf([new Uint8Array(1)]);
    const refused = await send(post(body.stream));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ error: { code: "rate_limited" } });
    expect(body.pulled()).toBe(0);
    expect(counted).toEqual(["admin", "admin"]);
  });

  it("refuses another origin, a wrong content type, a bad query and a large body", async () => {
    expect((await call(post(new Uint8Array(1), { origin: "https://evil.example" }))).status).toBe(
      403,
    );
    expect((await call(post(new Uint8Array(1), { "content-type": "text/plain" }))).status).toBe(
      400,
    );
    expect(
      (await call(post(new Uint8Array(1), {}, `${ORIGIN}/api/admin/uploads/x?name=toolong`)))
        .status,
    ).toBe(400);
    expect((await call(post(new Uint8Array(1), {}, `${ORIGIN}/api/admin/uploads/x`))).status).toBe(
      400,
    );
    expect((await call(post(new Uint8Array(11)))).status).toBe(413);
    expect(handler).not.toHaveBeenCalled();
  });

  it("answers a safe error when the handler fails, and logs one line with the correlation id", async () => {
    handler.mockRejectedValueOnce(new Error("secret detail"));
    const response = await call(post(new Uint8Array(1), { "x-correlation-id": CORRELATION_ID }));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret detail");
    expect(captured.lines().at(-1)).toMatchObject({
      message: "request handled",
      correlation_id: CORRELATION_ID,
      path: "/api/admin/uploads/x",
      status: 500,
    });
  });
});
