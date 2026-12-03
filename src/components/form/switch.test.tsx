import { fireEvent, render, screen } from "@testing-library/react";

import { Switch } from "./switch";

describe("the switch (design system 10.4)", () => {
  it("is a switch named in full, with its state in words beside it", () => {
    const changes: boolean[] = [];
    render(
      <Switch
        label="Estimated Band Score for Plus"
        checked={false}
        onChange={(on) => changes.push(on)}
        onText="Included"
        offText="Not included"
      />,
    );
    const control = screen.getByRole("switch", { name: "Estimated Band Score for Plus" });
    expect(control).not.toBeChecked();
    expect(screen.getByText("Not included")).toBeInTheDocument();
    fireEvent.click(control);
    expect(changes).toEqual([true]);
  });

  it("says On and Off by default", () => {
    render(<Switch label="Animations" checked onChange={() => undefined} />);
    expect(screen.getByRole("switch", { name: "Animations" })).toBeChecked();
    expect(screen.getByText("On")).toBeInTheDocument();
  });

  it("may be fixed, in the Student's playful form (design system 10.4, story 23)", () => {
    const changes: boolean[] = [];
    render(
      <Switch
        label="A Marking ready"
        checked
        disabled
        look="play"
        onChange={(on) => changes.push(on)}
      />,
    );
    const control = screen.getByRole("switch", { name: "A Marking ready" });
    expect(control).toBeDisabled();
    expect(control.closest("label")).toHaveAttribute("data-look", "play");
    fireEvent.click(control);
    expect(changes).toEqual([]);
  });
});
