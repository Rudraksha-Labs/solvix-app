import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { useState, type ReactNode } from "react";

import { countWordsLabel, PASTE_REFUSED, WritingBox } from "./writing-box";

/**
 * Ticket 27 (stories 111, 114 and 115; design system 10.10 `.w-task`): the box a Student writes
 * in. A live word count against the minimum; no browser spelling or grammar help; pasting and
 * dropping text are refused with a short message.
 */

function Box({ start = "", min = 50 }: { start?: string; min?: number }): ReactNode {
  const [text, setText] = useState(start);
  return (
    <WritingBox
      id="answer-1"
      label="Your answer to Task 1"
      text={text}
      minWords={min}
      onChange={setText}
    />
  );
}

const box = (): HTMLTextAreaElement =>
  screen.getByRole("textbox", { name: "Your answer to Task 1" });

/** Typing: the box's text becomes what it was with these words added. */
function type(words: string): void {
  fireEvent.change(box(), { target: { value: `${box().value}${words}` } });
}

describe("the writing box", () => {
  it("shows the live word count against the minimum while typing", () => {
    render(<Box min={5} />);
    expect(screen.getByText(countWordsLabel(0, 5))).toBeInTheDocument();
    expect(screen.getByText("5 to go")).toBeInTheDocument();
    type("The chart shows three");
    expect(screen.getByText(countWordsLabel(4, 5))).toBeInTheDocument();
    expect(screen.getByText("1 to go")).toBeInTheDocument();
    type(" districts.");
    expect(screen.getByText(countWordsLabel(5, 5))).toBeInTheDocument();
    expect(screen.getByText("Minimum reached")).toBeInTheDocument();
    expect(screen.queryByText(/to go/)).not.toBeInTheDocument();
  });

  it("counts what was saved before", () => {
    render(<Box start={"One two.\n\nThree"} min={150} />);
    expect(box()).toHaveValue("One two.\n\nThree");
    expect(screen.getByText(countWordsLabel(3, 150))).toBeInTheDocument();
  });

  it("says the count in words, with the meter as a picture of it", () => {
    render(<Box start="One two" min={4} />);
    const meter = screen.getByRole("meter", { name: "Words written against the minimum" });
    expect(meter).toHaveAttribute("aria-valuenow", "2");
    expect(meter).toHaveAttribute("aria-valuemax", "4");
    expect(meter.querySelector("i")?.style.getPropertyValue("--w")).toBe("50%");
  });

  it("switches off the browser's spelling, grammar and correcting help", () => {
    render(<Box />);
    const field = box();
    expect(field).toHaveAttribute("spellcheck", "false");
    expect(field).toHaveAttribute("autocorrect", "off");
    expect(field).toHaveAttribute("autocapitalize", "off");
    expect(field).toHaveAttribute("autocomplete", "off");
    expect(field).toHaveAttribute("data-gramm", "false");
    expect(field).toHaveAttribute("data-enable-grammarly", "false");
  });

  it("refuses pasted text and says why", () => {
    render(<Box start="Mine" />);
    const pasted = createEvent.paste(box(), {
      clipboardData: { getData: () => "Copied essay", types: ["text/plain"] },
    });
    fireEvent(box(), pasted);
    expect(pasted.defaultPrevented).toBe(true);
    expect(box()).toHaveValue("Mine");
    expect(screen.getByRole("alert")).toHaveTextContent(PASTE_REFUSED);
  });

  it("refuses text dropped into it", () => {
    render(<Box start="Mine" />);
    const dropped = createEvent.drop(box());
    fireEvent(box(), dropped);
    expect(dropped.defaultPrevented).toBe(true);
    const over = createEvent.dragOver(box());
    fireEvent(box(), over);
    expect(over.defaultPrevented).toBe(true);
    expect(box()).toHaveValue("Mine");
    expect(screen.getByRole("alert")).toHaveTextContent(PASTE_REFUSED);
  });

  it("puts the message away after a few seconds", () => {
    vi.useFakeTimers();
    try {
      render(<Box />);
      fireEvent.paste(box());
      expect(screen.getByRole("alert")).toHaveTextContent(PASTE_REFUSED);
      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(screen.queryByText(PASTE_REFUSED)).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a typed text with HTML in it as plain text", () => {
    render(<Box />);
    type('<b class="bold">bold</b>');
    expect(box()).toHaveValue('<b class="bold">bold</b>');
    expect(document.querySelector("b.bold")).toBeNull();
  });
});
