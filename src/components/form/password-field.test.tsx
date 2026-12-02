import { fireEvent, render, screen } from "@testing-library/react";

import { PasswordField } from "./password-field";

function type(text: string): void {
  fireEvent.input(screen.getByLabelText("Password"), { target: { value: text } });
}

describe("the password field (story 7)", () => {
  it("hides the password until Show is pressed, then shows it until Hide", () => {
    render(<PasswordField id="pw" name="password" label="Password" autoComplete="new-password" />);
    const field = screen.getByLabelText("Password");
    expect(field).toHaveAttribute("type", "password");
    const show = screen.getByRole("button", { name: "Show" });
    expect(show).toHaveAttribute("aria-pressed", "false");
    expect(show).toHaveAttribute("aria-controls", "pw");
    fireEvent.click(show);
    expect(field).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide" })).toHaveAttribute("aria-pressed", "true");
    expect(field).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(field).toHaveAttribute("type", "password");
  });

  it("shows the rule as the password is typed, and says when it is met", () => {
    render(<PasswordField id="pw" name="password" label="Password" showRule />);
    expect(screen.getByText("At least 10 characters")).toBeInTheDocument();
    type("abc");
    expect(screen.getByText("7 more to reach 10 characters")).toBeInTheDocument();
    type("abcdefghij");
    const met = screen.getByText("10 characters or more: good");
    expect(met.closest("[data-met]")).toHaveAttribute("data-met", "true");
  });

  it("is described by its rule, and by its error when there is one", () => {
    render(
      <PasswordField
        id="pw"
        name="password"
        label="Password"
        showRule
        error="Use at least 10 characters."
      />,
    );
    const field = screen.getByLabelText("Password");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(/Use at least 10 characters\./);
    expect(field).toHaveAccessibleDescription(/At least 10 characters/);
  });

  it("shows no rule on the log-in form", () => {
    render(<PasswordField id="pw" name="password" label="Password" />);
    expect(screen.queryByText("At least 10 characters")).toBeNull();
  });
});
