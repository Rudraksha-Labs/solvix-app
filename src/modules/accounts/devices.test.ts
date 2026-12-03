import { deviceWords } from "./index";

// Ticket 12, story 17: each device logged in is named in words from its browser's description.

describe("a device in words", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      "Safari on iPhone",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
      "Safari on Mac",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0",
      "Edge on Windows",
    ],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Linux"],
    [
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
      "Chrome on Android",
    ],
    ["SomethingElse/1.0 (Windows)", "A browser on Windows"],
    ["curl/8.0", "An unknown device"],
  ])("names %s", (userAgent, words) => {
    expect(deviceWords(userAgent)).toBe(words);
  });

  it("names a device without a description", () => {
    expect(deviceWords(null)).toBe("An unknown device");
  });
});
