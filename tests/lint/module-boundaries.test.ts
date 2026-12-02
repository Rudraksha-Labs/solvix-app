import path from "node:path";

import { RuleTester } from "eslint";

import { moduleBoundaries } from "../../eslint-rules/index.mjs";

const tester = new RuleTester();
const at = (file: string): string => path.join(process.cwd(), file);

tester.run("module-boundaries", moduleBoundaries, {
  valid: [
    { filename: at("src/app/page.ts"), code: 'import { start } from "@/modules/attempts";' },
    { filename: at("src/app/page.ts"), code: 'import { start } from "@/modules/attempts/index";' },
    {
      filename: at("src/modules/results/build.ts"),
      code: 'import { start } from "@/modules/attempts";',
    },
    // Inside its own module, a file may use the module's files and tables.
    { filename: at("src/modules/attempts/start.ts"), code: 'import { attempts } from "./tables";' },
    {
      filename: at("src/modules/attempts/clock/deadline.ts"),
      code: 'import { attempts } from "../tables";',
    },
    {
      filename: at("src/modules/attempts/start.ts"),
      code: 'import { x } from "@/modules/attempts/clock";',
    },
    { filename: at("src/lib/rate-limit/store.ts"), code: 'import { counters } from "./tables";' },
    {
      filename: at("src/app/page.ts"),
      code: 'import { z } from "zod"; import { cn } from "@/lib/utils";',
    },
  ],
  invalid: [
    {
      filename: at("src/modules/results/build.ts"),
      code: 'import { attempts } from "@/modules/attempts/tables";',
      errors: [{ messageId: "deepImport", data: { name: "attempts" } }],
    },
    {
      filename: at("src/modules/results/build.ts"),
      code: 'import { attempts } from "../attempts/tables";',
      errors: [{ messageId: "deepImport", data: { name: "attempts" } }],
    },
    {
      filename: at("src/app/page.ts"),
      code: 'import { start } from "@/modules/attempts/start";',
      errors: [{ messageId: "deepImport" }],
    },
    {
      filename: at("src/app/page.ts"),
      code: 'export { start } from "@/modules/attempts/start";',
      errors: [{ messageId: "deepImport" }],
    },
    {
      filename: at("src/app/page.ts"),
      code: 'export * from "@/modules/attempts/start";',
      errors: [{ messageId: "deepImport" }],
    },
    {
      filename: at("src/app/page.ts"),
      code: 'const load = () => import("@/modules/attempts/tables");',
      errors: [{ messageId: "deepImport" }],
    },
    {
      // The tables of a src/lib part belong to that part only.
      filename: at("src/app/api/health/route.ts"),
      code: 'import { counters } from "@/lib/rate-limit/tables";',
      errors: [{ messageId: "foreignTables", data: { folder: "src/lib/rate-limit" } }],
    },
  ],
});
