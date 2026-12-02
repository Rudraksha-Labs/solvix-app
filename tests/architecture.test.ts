// The layout of TRD section 4 and the route groups of the spec (Architecture): one folder per
// domain module, each with its public interface, and separate frames for Students and Admins.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DOMAIN_MODULES = [
  "accounts",
  "consultancies",
  "settings",
  "premium",
  "entitlements",
  "question-bank",
  "attempts",
  "objective-marking",
  "marking",
  "results",
  "progress",
  "notifications",
  "support",
  "mail",
  "files",
];

describe("the domain modules", () => {
  it.each(DOMAIN_MODULES)("%s has its public interface, index.ts", (name) => {
    expect(existsSync(path.join(ROOT, "src/modules", name, "index.ts"))).toBe(true);
  });

  it("are exactly the modules of the TRD", () => {
    expect(readdirSync(path.join(ROOT, "src/modules")).sort()).toEqual([...DOMAIN_MODULES].sort());
  });
});

describe("the route groups", () => {
  it.each(["src/app/(student)/layout.tsx", "src/app/(admin)/admin/layout.tsx"])(
    "%s is a frame",
    (file) => {
      expect(existsSync(path.join(ROOT, file))).toBe(true);
    },
  );
});
