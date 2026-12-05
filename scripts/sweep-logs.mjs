// The sweep of the logs (ticket 44; story 268; spec, Security): after the journeys have run
// against the stack, nothing private may be in what the application and the worker logged. No
// email address, password, code, key, session, proof or screenshot, and none of the words the
// journeys typed as a Student or an Admin (names, support ticket text, replies and notes).
// In CI, after the journeys:
//   docker compose logs --no-log-prefix app worker | node scripts/sweep-logs.mjs
// SWEEP_SECRETS adds more words to look for, separated by new lines.
import { readFileSync } from "node:fs";
import { env, exit, stderr, stdout } from "node:process";
import { fileURLToPath } from "node:url";

/** What the journeys type (tests/e2e) and the local stack's own values (sample.env). */
export const JOURNEY_WORDS = [
  "correct-horse-1",
  "local-admin-password",
  "Local Admin",
  "Sita Gurung",
  "We are checking the recording now.",
  "Uploaded the full recording again.",
  "solvix-minio-local-only",
];

/** Shapes that are private whatever their words: who someone is, secrets and files. */
export const PRIVATE_SHAPES = [
  ["an email address", /[\w.%+-]+@[\w-]+\.[\w.-]+/i],
  ["a one-time code", /"code"\s*:\s*"?\d{6}\b|\bcode=\d{6}\b/],
  ["an API key", /\bsk-[\w-]{16,}|\bAIza[\w-]{30,}|\bBearer\s+[\w.-]{8,}/],
  ["a session", /session_token=|better-auth\.session/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a PDF", /%PDF-|JVBERi0/],
  ["a picture", /iVBORw0KGgo|\u0089PNG|"\/9j\/4/],
];

/** Every private thing in the logs, as "line N: what"; none means the logs are clean. */
export function findLeaks(text, words = JOURNEY_WORDS) {
  const lines = text.split("\n");
  const shapes = lines.flatMap((line, index) =>
    PRIVATE_SHAPES.filter(([, shape]) => shape.test(line)).map(
      ([what]) => `line ${index + 1}: ${what}`,
    ),
  );
  const typed = lines.flatMap((line, index) =>
    words
      .filter((word) => word !== "" && line.includes(word))
      .map(() => `line ${index + 1}: words a journey typed`),
  );
  return [...shapes, ...typed];
}

/** The journeys' words and SWEEP_SECRETS, one per line. */
export function wordsToFind(extra = env["SWEEP_SECRETS"] ?? "") {
  return [...JOURNEY_WORDS, ...extra.split("\n").map((word) => word.trim())].filter(Boolean);
}

/** Reads the logs from a file or standard input; prints what leaked (never the line itself). */
export function main(path = "/dev/stdin") {
  const leaks = findLeaks(readFileSync(path, "utf8"), wordsToFind());
  if (leaks.length === 0) {
    stdout.write("The logs hold nothing private.\n");
    return 0;
  }
  stderr.write(`The logs hold something private:\n${leaks.join("\n")}\n`);
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) exit(main(process.argv[2]));
