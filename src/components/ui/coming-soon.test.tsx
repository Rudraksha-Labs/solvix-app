import { render, screen } from "@testing-library/react";

import { ComingSoon } from "./coming-soon";

describe("the Coming soon label (story 267, decision 130)", () => {
  it("says the same words everywhere", () => {
    render(<ComingSoon />);
    expect(screen.getByText("Coming soon")).toHaveAttribute("data-tag", "later");
  });
});
