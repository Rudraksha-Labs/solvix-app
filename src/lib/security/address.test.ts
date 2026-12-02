import { clientAddress } from "./address";

describe("the network address of a request", () => {
  it("is the one Cloudflare's tunnel gives", () => {
    const headers = new Headers({
      "cf-connecting-ip": "203.0.113.7",
      "x-forwarded-for": "1.1.1.1",
    });
    expect(clientAddress(headers)).toBe("203.0.113.7");
  });

  it("is the first forwarded address when there is no tunnel (local stack)", () => {
    expect(clientAddress(new Headers({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" }))).toBe(
      "198.51.100.4",
    );
  });

  it("understands IPv6", () => {
    expect(clientAddress(new Headers({ "cf-connecting-ip": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it.each([
    ["no header", {}],
    ["a header that is not an address", { "cf-connecting-ip": "'; DROP TABLE users; --" }],
    ["markup", { "x-forwarded-for": "<script>alert(1)</script>" }],
  ])('is "unknown" for %s, never what was sent', (_case, sent: Record<string, string>) => {
    expect(clientAddress(new Headers(sent))).toBe("unknown");
  });
});
