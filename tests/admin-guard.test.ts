// Story 178 and the Definition of Done (Permissions): every admin address answers "not found" to
// a Student and to a visitor, through one guard. This lists every admin page on disk and checks
// that each one, and the frame around them, calls the guard, and that every admin server action
// is written with defineAdminAction (which asks the same guard). The journeys in
// tests/e2e/admin.spec.ts open every route in ADMIN_ROUTES as a Student and as a visitor.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { ADMIN_ROUTES } from "@/app/(admin)/admin/_components/menu";

const ROOT = path.resolve(import.meta.dirname, "..");
const ADMIN_DIR = path.join(ROOT, "src/app/(admin)");

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

const FILES = filesUnder(ADMIN_DIR);
const PAGES = FILES.filter((file) => path.basename(file) === "page.tsx");
const FRAMES = FILES.filter((file) => /^(layout|page|route)\.tsx?$/.test(path.basename(file)));
const SERVER_FILES = FILES.filter((file) => /^["']use server["']/.test(readFileSync(file, "utf8")));

/** The address a page answers at: its folders, without route groups. */
function routeOf(file: string): string {
  const folders = path
    .relative(ADMIN_DIR, path.dirname(file))
    .split(path.sep)
    .filter((part) => !part.startsWith("("));
  return `/${folders.join("/")}`;
}

describe("the admin area's one guard (story 178)", () => {
  it("lists every admin page in ADMIN_ROUTES, and nothing else", () => {
    expect(PAGES.map(routeOf).sort()).toEqual([...ADMIN_ROUTES].sort());
  });

  it.each(FRAMES.map((file) => [path.relative(ROOT, file), file]))(
    "%s calls requireAdmin before drawing anything",
    (_name, file) => {
      expect(readFileSync(file, "utf8")).toMatch(/await requireAdmin\(\)/);
    },
  );

  it("has server actions only through defineAdminAction", () => {
    expect(SERVER_FILES.length).toBeGreaterThan(0);
    SERVER_FILES.forEach((file) => {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/\bdefine(Form)?Action\(/);
      expect(text).toMatch(/defineAdminAction\(/);
    });
  });
});
