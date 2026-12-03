import { fireEvent, render, screen } from "@testing-library/react";

import { ProfileMenu } from "./profile-menu";

vi.mock("../../(auth)/actions", () => ({ logOut: vi.fn(() => Promise.resolve(null)) }));

function openMenu(): HTMLElement {
  render(<ProfileMenu name="Sita Gurung" email="sita@example.com" />);
  const mark = screen.getByText("SG");
  fireEvent.click(mark);
  return mark;
}

describe("the profile menu (story 44, design system 10.15)", () => {
  it("is the Student's initials, opening their name and email", () => {
    openMenu();
    expect(screen.getByText("Sita Gurung")).toBeVisible();
    expect(screen.getByText("sita@example.com")).toBeVisible();
  });

  it("holds Settings, My tickets and Log out", () => {
    openMenu();
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    expect(screen.getByRole("link", { name: "My tickets" })).toHaveAttribute("href", "/tickets");
    expect(screen.getByRole("button", { name: "Log out" })).toBeVisible();
  });

  it("shows no Tier and no days left (decision 132)", () => {
    openMenu();
    const menu = screen.getByText("Sita Gurung").closest("details");
    expect(menu?.textContent).not.toMatch(/Basic|Plus|Max|Tier|Trial|day/i);
  });

  it("closes on Escape and gives focus back to the mark", () => {
    const mark = openMenu();
    const details = mark.closest("details");
    expect(details).toHaveAttribute("open");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(details).not.toHaveAttribute("open");
    expect(mark).toHaveFocus();
  });

  it("closes when one of its links is chosen", () => {
    const mark = openMenu();
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    expect(mark.closest("details")).not.toHaveAttribute("open");
  });

  it("closes on a press outside", () => {
    const mark = openMenu();
    fireEvent.click(document.body);
    expect(mark.closest("details")).not.toHaveAttribute("open");
  });
});
