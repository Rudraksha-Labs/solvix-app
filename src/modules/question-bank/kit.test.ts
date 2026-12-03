import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { listZip } from "@/lib/zip/server";
import { checkZip } from "@tests/support/format-checker";

import { kitFiles, kitJson } from "../../../scripts/format-kit.mjs";

import { EXAMPLE_FOLDERS, formatDownload, WHOLE_KIT } from "./kit";

// Story 232: the format's folder an Admin downloads is the one in docs, packed whole, and each
// example is a zip the checker accepts.

const ROOT = path.resolve(import.meta.dirname, "../../..");

describe("the Standard Test Format to download (story 232)", () => {
  it("is packed from the docs folder as it is now (run `pnpm format-kit` after a change)", () => {
    const packed = readFileSync(
      path.join(ROOT, "src/modules/question-bank/format-kit.json"),
      "utf8",
    );
    expect(packed).toBe(kitJson());
  });

  it("is the same as the workspace's copy, when the workspace is here", () => {
    const workspace = path.resolve(ROOT, "../docs/solvix-test-format");
    if (!existsSync(workspace)) return;
    expect(kitFiles(workspace)).toEqual(kitFiles());
  });

  it("gives the whole folder with its README, the checker and the templates", () => {
    const whole = formatDownload(WHOLE_KIT);
    expect(whole?.fileName).toBe("solvix-test-format.zip");
    const listed = listZip(whole?.bytes ?? new Uint8Array(), { maxFiles: 1000, maxUnpacked: 1e9 });
    const names = listed.ok ? listed.entries.map((entry) => entry.name) : [];
    expect(names).toContain("solvix-test-format/README.md");
    expect(names).toContain("solvix-test-format/check.py");
    expect(names.some((name) => name.startsWith("solvix-test-format/templates/"))).toBe(true);
  });

  it.each(EXAMPLE_FOLDERS)("gives the example %s as a zip the checker accepts", (name) => {
    const download = formatDownload(name);
    expect(download?.fileName).toBe(`${name}.zip`);
    expect(["ACCEPTED", "ACCEPTED AS A DRAFT"]).toContain(
      checkZip(download?.bytes ?? new Uint8Array()).result,
    );
  });

  it("gives nothing for any other name", () => {
    expect(formatDownload("../secrets")).toBeNull();
    expect(formatDownload("examples")).toBeNull();
    expect(EXAMPLE_FOLDERS.length).toBeGreaterThan(0);
  });
});
