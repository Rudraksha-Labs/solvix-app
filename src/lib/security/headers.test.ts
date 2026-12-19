import { contentSecurityPolicy, newNonce, STATIC_SECURITY_HEADERS } from "./headers";

const STORE = "https://account.r2.cloudflarestorage.com";

function directives(policy: string): Map<string, string> {
  return new Map(policy.split("; ").map((part) => [part.split(" ")[0] ?? "", part]));
}

describe("contentSecurityPolicy", () => {
  const production = directives(
    contentSecurityPolicy({ nonce: "abc", storageOrigin: STORE, development: false, https: true }),
  );

  it("allows scripts and styles only with this response's nonce", () => {
    expect(production.get("script-src")).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(production.get("style-src")).toBe(
      "style-src 'self' 'nonce-abc' 'unsafe-hashes' 'sha256-aqNNdDLnnrDOnTNdkJpYlAxKVJtLt9CtFLklmInuUAE='",
    );
  });

  it("allows, of inline style attributes, only React's display:none for a part streamed in an SVG", async () => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("display:none"));
    const hash = Buffer.from(digest).toString("base64");
    const style = production.get("style-src") ?? "";
    expect(style).toContain(`'sha256-${hash}'`);
    expect(style).not.toContain("'unsafe-inline'");
    expect(style.match(/'sha256-/g)).toHaveLength(1);
  });

  it("is never framed and loads nothing from outside but the file store and YouTube's player", () => {
    expect(production.get("frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(production.get("object-src")).toBe("object-src 'none'");
    expect(production.get("default-src")).toBe("default-src 'self'");
    expect(production.get("connect-src")).toBe(`connect-src 'self' ${STORE}`);
    expect(production.get("frame-src")).toBe(
      "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
    );
    expect(production.has("upgrade-insecure-requests")).toBe(true);
  });

  it("allows eval only in development, and upgrades plain HTTP only when served over HTTPS", () => {
    const local = contentSecurityPolicy({
      nonce: "n",
      storageOrigin: STORE,
      development: true,
      https: false,
    });
    expect(local).toContain("'unsafe-eval'");
    expect(local).not.toContain("upgrade-insecure-requests");
    expect([...production.values()].join(";")).not.toContain("unsafe-eval");
  });
});

describe("the fixed headers", () => {
  it("set HSTS, no sniffing, no framing, a strict referrer and a permissions policy", () => {
    expect(STATIC_SECURITY_HEADERS).toMatchObject({
      "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    expect(STATIC_SECURITY_HEADERS["Permissions-Policy"]).toContain("camera=()");
  });
});

describe("newNonce", () => {
  it("is new for every response", () => {
    expect(newNonce()).not.toBe(newNonce());
    expect(newNonce().length).toBeGreaterThanOrEqual(40);
  });
});
