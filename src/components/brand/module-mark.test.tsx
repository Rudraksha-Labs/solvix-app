import { render } from "@testing-library/react";

import { ModuleMark } from "./module-mark";

describe("the small Module mark of the admin area (design system 13, .ax-mod)", () => {
  it("draws the Module's glyph on the Module's colour, hidden from screen readers", () => {
    const { container } = render(<ModuleMark module="listening" />);
    const mark = container.firstElementChild;
    expect(mark).toHaveAttribute("data-m", "listening");
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark?.querySelector("svg")).not.toBeNull();
  });

  it("is not the sign-up board's chip", () => {
    const { container } = render(<ModuleMark module="reading" />);
    expect(container.firstElementChild).not.toHaveAttribute("data-module");
  });
});
