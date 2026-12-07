import { render, screen } from "@testing-library/react";

import { MarkLoader, MarkShapes } from "./solvix-mark";

// The loader (owner, 7 December 2026: "Corner chase"): the mark's four shapes follow each other
// round the corners while a page loads; the logo does the same while the pointer is on it.

describe("the Solvix loader", () => {
  it("is a status named Loading, with the moving mark and the word", () => {
    render(<MarkLoader />);
    const status = screen.getByRole("status", { name: "Loading" });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Loading");
    expect(status.querySelector("svg")).toHaveAttribute("data-moving", "always");
  });

  it("keeps the logo's shapes still until hovered", () => {
    render(<MarkShapes />);
    expect(screen.getByTestId("mark-shapes")).toHaveAttribute("data-moving", "hover");
    expect(screen.getByTestId("mark-shapes").querySelectorAll("rect")).toHaveLength(4);
  });
});
