// Packs docs/solvix-test-format (the copy of the workspace's format folder) into
// src/modules/question-bank/format-kit.json, so the admin format page can offer the folder and
// each example as a download from inside the application (ticket 17). Run it after changing the
// format folder: `pnpm format-kit`. A test fails while the packed copy is out of date.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.join(ROOT, "docs/solvix-test-format");
const TARGET = path.join(ROOT, "src/modules/question-bank/format-kit.json");

/** Every file under the folder, hidden ones left out, in a fixed order. */
export function kitFiles(folder = SOURCE) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"),
    )
    .filter(
      (name) => !name.split("/").some((part) => part.startsWith(".") || part === "__pycache__"),
    )
    .sort()
    .map((name) => ({
      path: name,
      base64: readFileSync(path.join(folder, name)).toString("base64"),
    }));
}

export function kitJson() {
  return `${JSON.stringify({ files: kitFiles() }, null, 1)}\n`;
}

if (process.argv[1] === import.meta.filename) writeFileSync(TARGET, kitJson());
