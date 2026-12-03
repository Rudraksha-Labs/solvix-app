import { fireEvent, render, screen } from "@testing-library/react";

import type { Highlight } from "./highlights";
import { PassageText, REMOVE_TITLE } from "./passage-text";

// Ticket 20 (stories 86 and 88; decision 76): the passage at one reading size, with no text size
// buttons, and the Student's highlights drawn in, each removed by pressing it.

const PASSAGE = {
  title: "After dark",
  paragraphs: [
    { letter: "A", text: "Night markets open late." },
    { letter: "B", text: "<script>alert(1)</script> is shown as text." },
  ],
};

const MARKETS: Highlight = { passage: 0, paragraph: 0, from: 6, to: 13 };

function shown(highlighting: boolean, highlights: readonly Highlight[] = [MARKETS]) {
  const onRemove = vi.fn();
  render(
    <PassageText
      passage={PASSAGE}
      index={0}
      highlights={highlights}
      highlighting={highlighting}
      onRemove={onRemove}
    />,
  );
  return onRemove;
}

describe("the passage", () => {
  it("shows its title and lettered paragraphs as typed, with no text size buttons", () => {
    shown(false, []);
    expect(screen.getByRole("article", { name: "Passage 1" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "After dark" })).toBeInTheDocument();
    expect(screen.getByText("<script>alert(1)</script> is shown as text.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws a highlight over its words, leaving the rest of the paragraph as it was", () => {
    shown(false);
    const mark = screen.getByTitle(REMOVE_TITLE);
    expect(mark.tagName).toBe("MARK");
    expect(mark).toHaveTextContent(/^markets$/);
    expect(mark.parentElement).toHaveTextContent(/^Night markets open late\.$/);
  });

  it("draws only the highlights of its own passage", () => {
    shown(false, [{ ...MARKETS, passage: 1 }]);
    expect(screen.queryByTitle(REMOVE_TITLE)).toBeNull();
  });

  it("removes a highlight when it is pressed", () => {
    const onRemove = shown(false);
    fireEvent.click(screen.getByTitle(REMOVE_TITLE));
    expect(onRemove).toHaveBeenCalledWith(MARKETS);
  });

  it("lets the keyboard remove a highlight while Highlight is on", () => {
    const onRemove = shown(true);
    const mark = screen.getByRole("button", { name: "Remove the highlight on “markets”" });
    fireEvent.keyDown(mark, { key: "Tab" });
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.keyDown(mark, { key: "Enter" });
    fireEvent.keyDown(mark, { key: " " });
    expect(onRemove).toHaveBeenCalledTimes(2);
  });
});
