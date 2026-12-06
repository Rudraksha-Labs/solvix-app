// Packs docs/demo-tests (the demo seed's own Tests, written for Solvix in the Standard Test
// Format) into src/bin/seed/demo-tests.json, so the seed reads them from inside the application
// (ticket 45). Run it after changing a demo Test: `pnpm demo-tests`. A test fails while the
// packed copy is out of date.
import { writeFileSync } from "node:fs";
import path from "node:path";

import { kitFiles } from "./format-kit.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.join(ROOT, "docs/demo-tests");
const TARGET = path.join(ROOT, "src/bin/seed/demo-tests.json");

export function demoTestsJson() {
  return `${JSON.stringify({ files: kitFiles(SOURCE) }, null, 1)}\n`;
}

if (process.argv[1] === import.meta.filename) writeFileSync(TARGET, demoTestsJson());
