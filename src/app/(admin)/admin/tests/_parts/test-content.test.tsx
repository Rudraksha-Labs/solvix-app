import { render, screen } from "@testing-library/react";

import { testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import { TestContent } from "./test-content";

// Ticket 09: the Admin's Test page shows a diagram as Students see it, by its short-lived address,
// or says it is not added yet.

function readingModule(): TestFile {
  const folder = formatFolders("templates").find((item) => item.name === "reading-module");
  const bytes = folder?.files["test.json"];
  if (bytes === undefined) throw new Error("no reading-module template");
  return testFileSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
}

describe("a Reading Test's diagram on the Admin's Test page", () => {
  it("shows the diagram by its address", () => {
    render(
      <TestContent
        test={readingModule()}
        pictures={[{ name: "passage-3-diagram.png", url: "https://files.test/diagram.png" }]}
      />,
    );
    const picture = screen.getByRole("img", { name: /passage-3-diagram\.png/ });
    expect(picture.getAttribute("src")).toContain("diagram.png");
  });

  it("says the diagram is not added yet when it has no address", () => {
    render(<TestContent test={readingModule()} pictures={[]} />);
    expect(screen.queryByRole("img", { name: /passage-3-diagram\.png/ })).toBeNull();
    expect(
      screen.getByText(
        /passage-3-diagram\.png is not added yet: add it under Pictures and recordings\./,
      ),
    ).toBeTruthy();
  });
});
