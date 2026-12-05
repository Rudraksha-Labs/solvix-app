import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { Fill } from "./fill";

// The page's Content Security Policy refuses a `style` attribute written by the server, so a
// meter's fill is set on the element once the page runs, and its place in the stagger is an
// attribute (ticket 44 and the open bug of 5 December 2026).

describe("a meter's fill", () => {
  it("is set on the element, not written as a style attribute", () => {
    const { container } = render(<Fill share={0.25} index={2} />);
    const fill = container.querySelector("i");
    expect(fill?.style.width).toBe("25%");
    expect(fill).toHaveAttribute("data-i", "2");
    expect(fill).toHaveClass("meter-in");
    expect(fill?.outerHTML).not.toContain("--i");
  });

  it("stands still without a place in the stagger", () => {
    const { container } = render(<Fill share={0.5} />);
    const fill = container.querySelector("i");
    expect(fill?.style.width).toBe("50%");
    expect(fill).not.toHaveClass("meter-in");
  });

  it("is never written as a style attribute by the server", () => {
    expect(renderToString(<Fill share={0.5} index={1} />)).not.toContain("style=");
  });

  it("keeps a share between nothing and full", () => {
    const { container, rerender } = render(<Fill share={1.4} index={0} />);
    expect(container.querySelector("i")?.style.width).toBe("100%");
    rerender(<Fill share={-1} index={0} />);
    expect(container.querySelector("i")?.style.width).toBe("0%");
  });
});
