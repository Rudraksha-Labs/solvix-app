import { fireEvent, render, screen } from "@testing-library/react";

import { SomethingWentWrong } from "./something-went-wrong";

describe("something went wrong (story 264)", () => {
  it("says what to do next, with Try again and a way home", () => {
    const retry = vi.fn();
    render(<SomethingWentWrong retry={retry} />);
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to Home" })).toHaveAttribute("href", "/");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
