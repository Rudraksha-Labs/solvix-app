import { z } from "zod";

import { zipFiles } from "@/lib/zip";
import {
  formatDownload,
  importTests,
  publishedTests,
  publishTest,
  type ImportedTest,
} from "@/modules/question-bank";

import packed from "./demo-tests.json";
import type { DemoTests, SeedDeps } from "./deps";

/**
 * The demo's Tests (ticket 45): Express and Module Tests of Reading, Listening and Writing, all
 * written for Solvix. Five folders are kept in docs/demo-tests, prepared in the Standard Test
 * Format and passed by its checker, and packed into the application by `pnpm demo-tests`; three
 * come from the format's own examples. Each is imported and published as an Admin does, so every
 * Student is told.
 */

const packSchema = z.strictObject({
  files: z.array(z.strictObject({ path: z.string(), base64: z.string() })),
});

const EXAMPLES = [
  "reading-express-rooftop-gardens",
  "writing-express-two-rivers",
  "writing-module-academic-writing-1",
];

/** The demo's own folders as one zip, each Test in its own folder. */
function ownZip(): Uint8Array {
  return zipFiles(
    packSchema.parse(packed).files.map((file) => ({
      name: file.path,
      bytes: new Uint8Array(Buffer.from(file.base64, "base64")),
    })),
  );
}

function exampleZips(): Uint8Array[] {
  return EXAMPLES.flatMap((name) => formatDownload(name)?.bytes ?? []);
}

async function imported(deps: SeedDeps, adminId: string, zip: Uint8Array) {
  const report = await importTests(deps.db, deps.storage, {
    admin: { userId: adminId, role: "admin" },
    zip,
    sourceName: "demo seed",
    at: deps.now(),
    checkVideo: deps.checkVideo,
  });
  if (report.refusedWhole !== null) throw new Error("The demo Tests were refused.");
  return report.tests;
}

async function published(deps: SeedDeps, adminId: string, test: ImportedTest): Promise<void> {
  if (test.testId === null || test.outcome !== "accepted")
    throw new Error(`The demo Test "${test.title ?? test.folder}" could not be published.`);
  const result = await publishTest(deps.db, { adminId, testId: test.testId, at: deps.now() });
  if (!result.ok) throw new Error(`The demo Test "${test.title ?? ""}" was not published.`);
}

/** Import and publish the demo Tests; every published Test by its title. */
export async function demoTests(deps: SeedDeps, adminId: string): Promise<DemoTests> {
  let added = 0;
  for (const zip of [ownZip(), ...exampleZips()]) {
    const tests = await imported(deps, adminId, zip);
    for (const test of tests) await published(deps, adminId, test);
    added += tests.length;
  }
  deps.logger.info("seed: tests ready", { testsAdded: added });
  const all = await publishedTests(deps.db);
  return new Map(all.map((test) => [test.title, test.id]));
}
