import { writeFileSync } from "node:fs";

import { promptDocument } from "@/modules/marking";

/**
 * Writes src/modules/marking/provider/PROMPT.md from the code that sends the prompt (owner, 9 December
 * 2026): `pnpm marking:prompt`. Run it after changing the prompt or the checklist; a test fails
 * while the document is out of date.
 */
writeFileSync("src/modules/marking/provider/PROMPT.md", promptDocument());
process.stdout.write("Written src/modules/marking/provider/PROMPT.md\n");
