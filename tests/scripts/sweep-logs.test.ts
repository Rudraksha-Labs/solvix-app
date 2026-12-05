// The sweep of the logs (ticket 44; story 268): after the journeys, nothing private may be in
// what the application and the worker logged. It names the line and what kind of thing leaked,
// never the leak itself.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { findLeaks, main, wordsToFind } from "../../scripts/sweep-logs.mjs";

const CLEAN = [
  '{"level":"info","correlation_id":"c1","message":"request","method":"GET","path":"/tickets/ST-4"}',
  '{"level":"info","correlation_id":"c2","message":"answers saved","attemptId":"0b6f7a0e-1c55-4a8e-9a0d-7f0f0f0f0f0f","password":"[redacted]"}',
  "▲ Next.js 16.4.6",
].join("\n");

describe("the sweep of the logs", () => {
  it("finds nothing in clean logs: ids, paths and redacted fields", () => {
    expect(findLeaks(CLEAN)).toEqual([]);
  });

  it.each([
    ["an email address", '{"message":"x","to":"sita.gurung@example.com"}'],
    ["a one-time code", '{"message":"x","code":"481516"}'],
    ["a one-time code", "GET /confirm-email?code=481516"],
    ["an API key", '{"error":"401 for key sk-ant-api03-abcdefghijklmnop"}'],
    ["an API key", '{"error":"bad key AIzaSyA1234567890abcdefghijklmnopqrstu"}'],
    ["an API key", '{"header":"Bearer eyJhbGciOiJIUzI1NiJ9"}'],
    ["a session", "cookie: __Secure-solvix.session_token=abc"],
    ["a private key", "-----BEGIN RSA PRIVATE KEY-----"],
    ["a PDF", '{"body":"JVBERi0xLjQK"}'],
    ["a picture", '{"body":"iVBORw0KGgoAAAANSUhEUg"}'],
  ])("finds %s", (what, line) => {
    expect(findLeaks(`${CLEAN}\n${line}`)).toEqual([`line 4: ${what}`]);
  });

  it("finds the words a journey typed, without repeating them", () => {
    const leaks = findLeaks('{"message":"reply","text":"We are checking the recording now."}');
    expect(leaks).toEqual(["line 1: words a journey typed"]);
    expect(leaks.join()).not.toContain("recording");
  });

  it("looks for more words from SWEEP_SECRETS, one per line", () => {
    expect(wordsToFind("first-admin-pass\n\n  other  ")).toEqual(
      expect.arrayContaining(["first-admin-pass", "other", "Sita Gurung"]),
    );
    expect(findLeaks("logged first-admin-pass", wordsToFind("first-admin-pass"))).toHaveLength(1);
  });

  it("answers 0 for clean logs and 1 for a leak, from a file", () => {
    const folder = mkdtempSync(join(tmpdir(), "sweep-"));
    writeFileSync(join(folder, "clean.log"), CLEAN);
    writeFileSync(join(folder, "leak.log"), `${CLEAN}\nSita Gurung logged in`);
    const quiet = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const loud = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(main(join(folder, "clean.log"))).toBe(0);
    expect(main(join(folder, "leak.log"))).toBe(1);
    expect(String(loud.mock.calls[0]?.[0])).not.toContain("Sita");
    expect(quiet).toHaveBeenCalled();
  });
});
