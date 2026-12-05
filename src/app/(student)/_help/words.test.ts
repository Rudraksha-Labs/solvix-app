import { browserWords, sentWords, slowDownWords, subjectForPath } from "./words";

// Ticket 41 (stories 166 to 168): what a report is about where the page decides it, the device
// in words, and the sent line.

describe("what a report is about, chosen in advance where it fits", () => {
  it.each([
    ["/results/4b6f5f0e-3c1d-4a51-9a9b-0f8f6c2d1e11", "result"],
    ["/results", null],
    ["/tests/4b6f5f0e-3c1d-4a51-9a9b-0f8f6c2d1e11", "test"],
    ["/tests", null],
    ["/tiers", "premium"],
    ["/tiers/request", "premium"],
    ["/settings", "account"],
    ["/settings/goal", "account"],
    ["/", null],
    ["/progress", null],
    ["/tickets", null],
  ] as const)("%s: %s", (path, subject) => {
    expect(subjectForPath(path)).toBe(subject);
  });
});

describe("the device in words", () => {
  it.each([
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
      "Chrome on Android",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      "Safari on iPhone",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0",
      "Edge on Windows",
    ],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Linux"],
    ["something else", "A browser"],
  ])("%s", (agent, words) => {
    expect(browserWords(agent)).toBe(words);
  });
});

describe("after sending", () => {
  it("names the ticket and says where the reply comes", () => {
    expect(sentWords(1041)).toBe(
      "Ticket ST-1041 is open. We will reply here and in your Notifications.",
    );
  });

  it("says how long to wait when slowed down", () => {
    expect(slowDownWords(30)).toContain("Try again in 1 minute,");
    expect(slowDownWords(600)).toContain("Try again in 10 minutes,");
  });
});
