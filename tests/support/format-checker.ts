import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * The format's own checker, `docs/solvix-test-format/check.py`, run on a folder or a zip, so a
 * test can hold the import to the same verdict (ticket 17; spec, Testing Decisions: "every file
 * check.py refuses is refused by the schema too").
 */

export const FORMAT_FOLDER = path.resolve(import.meta.dirname, "../../docs/solvix-test-format");
const CHECKER = path.join(FORMAT_FOLDER, "check.py");

export type CheckerVerdict = {
  readonly result: "REFUSED" | "ACCEPTED AS A DRAFT" | "ACCEPTED" | "NONE";
  /** Every PROBLEM line, as printed after "PROBLEM". */
  readonly problems: readonly string[];
  readonly output: string;
};

function verdictOf(output: string): CheckerVerdict {
  const lines = output.split("\n");
  const problems = lines
    .filter((line) => line.startsWith("  PROBLEM  "))
    .map((line) => line.slice("  PROBLEM  ".length));
  const result = lines.find((line) => line.startsWith("  Result: "));
  const word = /Result: (REFUSED|ACCEPTED AS A DRAFT|ACCEPTED)/.exec(result ?? "")?.[1];
  return {
    result:
      word === "REFUSED" || word === "ACCEPTED AS A DRAFT" || word === "ACCEPTED" ? word : "NONE",
    problems,
    output,
  };
}

/** Runs the checker on a path; its exit code says only whether anything was refused. */
export function runChecker(target: string): CheckerVerdict {
  try {
    return verdictOf(execFileSync("python3", ["-I", CHECKER, target], { encoding: "utf8" }));
  } catch (error) {
    const stdout =
      typeof error === "object" && error !== null && "stdout" in error ? error.stdout : "";
    return verdictOf(typeof stdout === "string" ? stdout : "");
  }
}

/** Writes a Test folder to a temporary place, runs the checker on it, then removes it. */
export function checkFolder(files: Readonly<Record<string, string | Uint8Array>>): CheckerVerdict {
  const folder = mkdtempSync(path.join(tmpdir(), "solvix-format-"));
  try {
    Object.entries(files).forEach(([name, body]) => {
      writeFileSync(path.join(folder, name), body);
    });
    return runChecker(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Writes a zip to a temporary place and runs the checker on it. */
export function checkZip(bytes: Uint8Array): CheckerVerdict {
  const folder = mkdtempSync(path.join(tmpdir(), "solvix-format-"));
  try {
    const file = path.join(folder, "upload.zip");
    writeFileSync(file, bytes);
    return runChecker(file);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The folders of examples or templates, each as its files. */
export function formatFolders(
  kind: "examples" | "templates",
): { readonly name: string; readonly files: Readonly<Record<string, Uint8Array>> }[] {
  const base = path.join(FORMAT_FOLDER, kind);
  return readdirSync(base).map((name) => ({
    name,
    files: Object.fromEntries(
      readdirSync(path.join(base, name)).map((file) => [
        file,
        new Uint8Array(readFileSync(path.join(base, name, file))),
      ]),
    ),
  }));
}
