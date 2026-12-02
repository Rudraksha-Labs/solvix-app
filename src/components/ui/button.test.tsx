import { render, screen } from "@testing-library/react";

import { Button } from "./button";

describe("Button (shadcn/ui)", () => {
  it("renders a button with its label", () => {
    render(<Button type="button">Start the test</Button>);
    expect(screen.getByRole("button", { name: "Start the test" })).toHaveAttribute(
      "data-slot",
      "button",
    );
  });
});
