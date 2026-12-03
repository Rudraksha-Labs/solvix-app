import { render, screen } from "@testing-library/react";

import { CreditLine } from "./credit-line";

describe("the credit line (story 275, decisions 138 and 144)", () => {
  it("names the year, Solvix and who makes it", () => {
    render(<CreditLine year={2027} />);
    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent("© 2027 Solvix. All rights reserved.");
    expect(footer).toHaveTextContent("A product of Rudraksha Labs");
  });

  it("shows the name in plain bold, with no typing and no caret", () => {
    render(<CreditLine year={2027} />);
    const name = screen.getByText("Rudraksha Labs");
    expect(name.tagName).toBe("B");
    expect(name.children).toHaveLength(0);
    expect(name.className).not.toMatch(/typ|caret/);
  });
});
