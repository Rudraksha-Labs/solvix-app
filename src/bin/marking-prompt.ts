import { writeFileSync } from "node:fs";

import { promptDocument } from "@/modules/marking";

/**
 * Writes docs/writing-marking-prompt.md from the code that sends the prompt (owner, 9 December
 * 2026): `pnpm marking:prompt`. Run it after changing the prompt or the checklist; a test fails
 * while the document is out of date.
 */
writeFileSync("docs/writing-marking-prompt.md", promptDocument());
process.stdout.write("Written docs/writing-marking-prompt.md\n");
