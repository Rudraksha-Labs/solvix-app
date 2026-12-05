import { render } from "@testing-library/react";

import { Fill } from "./fill";

// The page's Content Security Policy refuses a `style` attribute written by the server, so a
// meter's fill and its place in the stagger are set on the element once the page runs.

describe("a meter's fill", () => {
  it("is set on the element, not written as a style attribute", () => {
    const { container } = render(<Fill share={0.25} index={2} />);
    const fill = container.querySelector("i");
    expect(fill?.style.width).toBe("25%");
    expect(fill?.style.getPropertyValue("--i")).toBe("2");
    expect(fill).toHaveClass("meter-in");
  });

  it("keeps a share between nothing and full", () => {
    const { container, rerender } = render(<Fill share={1.4} index={0} />);
    expect(container.querySelector("i")?.style.width).toBe("100%");
    rerender(<Fill share={-1} index={0} />);
    expect(container.querySelector("i")?.style.width).toBe("0%");
  });
});
