import { readFileSync } from "node:fs";

import { promptDocument } from "./prompt-document";

// Owner, 9 December 2026: the prompt is kept in one file to review, and the document made from it
// is always the same as what is sent.
describe("the Writing marking prompt document", () => {
  it("is the same as the prompt the code sends (run pnpm marking:prompt after a change)", () => {
    expect(readFileSync("src/modules/marking/provider/PROMPT.md", "utf8")).toBe(promptDocument());
  });

  it("holds the instructions, an example of the data, the reply's shape and both checklists", () => {
    const document = promptDocument();
    for (const heading of [
      "## 1. The instructions (system message)",
      "## 2. The data (user message), an example",
      "## 3. The reply: JSON in exactly this shape",
      "## 4. The checklist, Task 1",
      "## 5. The checklist, Task 2",
    ])
      expect(document).toContain(heading);
    expect(document).toContain("`tr-9b`");
    expect(document).toContain("`ta-4a`");
  });
});
