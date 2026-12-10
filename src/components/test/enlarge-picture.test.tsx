import { fireEvent, render, screen, within } from "@testing-library/react";

import { EnlargePicture, ENLARGE } from "./enlarge-picture";

// A picture in a test (a Diagram, a Writing Task 1's picture; owner, 8 December 2026): a small
// button in the picture's corner opens it filling the screen; there it can be zoomed in and
// scrolled, and back to fit; Escape closes it.

function open() {
  render(
    <EnlargePicture
      src="https://files.example/d.png"
      alt="A plan of the museum"
      label="Open larger"
      title="The diagram"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open larger" }));
  return screen.getByRole("dialog", { name: "The diagram" });
}

describe("enlarging a picture", () => {
  it("shows a small corner button with its name, and no words beside it", () => {
    render(
      <EnlargePicture
        src="https://files.example/d.png"
        alt="A plan"
        label="Open larger"
        title="The diagram"
      />,
    );
    const button = screen.getByRole("button", { name: "Open larger" });
    expect(button).toHaveAttribute("title", "Open larger");
    expect(button).toHaveTextContent("");
  });

  it("opens the picture filling the screen, fitted to it", () => {
    const dialog = open();
    expect(dialog).toHaveAttribute("data-picture", "true");
    expect(within(dialog).getByRole("button", { name: ENLARGE.zoomIn })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("zooms in and back to fit", () => {
    const dialog = open();
    fireEvent.click(within(dialog).getByRole("button", { name: ENLARGE.zoomIn }));
    const zoomed = within(dialog).getByRole("button", { name: ENLARGE.fit });
    expect(zoomed).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(zoomed);
    expect(within(dialog).getByRole("button", { name: ENLARGE.zoomIn })).toBeInTheDocument();
  });

  it("closes with Escape, fitted again when opened next", () => {
    const dialog = open();
    fireEvent.click(within(dialog).getByRole("button", { name: ENLARGE.zoomIn }));
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open larger" }));
    expect(screen.getByRole("button", { name: ENLARGE.zoomIn })).toBeInTheDocument();
  });
});
