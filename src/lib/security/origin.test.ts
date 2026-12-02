import { isChange, isSameOrigin } from "./origin";

const APP = "https://solvix.example";

describe("isSameOrigin", () => {
  it.each([
    ["GET", {}, true],
    ["HEAD", { origin: "https://evil.example" }, true],
    ["OPTIONS", {}, true],
    ["POST", { origin: APP }, true],
    ["POST", { origin: "https://evil.example" }, false],
    ["POST", { origin: "https://solvix.example.evil.example" }, false],
    ["POST", { origin: "null" }, false],
    ["PUT", { "sec-fetch-site": "same-origin" }, true],
    ["DELETE", { "sec-fetch-site": "cross-site" }, false],
    ["PATCH", {}, false],
    ["post", { origin: "http://solvix.example" }, false],
  ])("%s with %j is allowed: %s", (method, headers, allowed) => {
    expect(isSameOrigin({ method, headers: new Headers(headers), appOrigin: APP })).toBe(allowed);
  });

  it("treats every method but GET, HEAD and OPTIONS as a change", () => {
    expect(["GET", "head", "OPTIONS"].map(isChange)).toEqual([false, false, false]);
    expect(["POST", "put", "PATCH", "DELETE"].map(isChange)).toEqual([true, true, true, true]);
  });
});
