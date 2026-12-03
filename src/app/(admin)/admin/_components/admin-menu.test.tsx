import { fireEvent, render, screen, within } from "@testing-library/react";

import { AdminMenu } from "./admin-menu";

const where = vi.hoisted(() => ({ path: "/admin" }));

vi.mock("next/navigation", () => ({ usePathname: () => where.path }));

function lists(): { side: HTMLElement; bar: HTMLElement } {
  const nav = screen.getByRole("navigation", { name: "Admin menu" });
  const [side, bar] = within(nav).getAllByRole("list");
  if (side === undefined || bar === undefined) throw new Error("two lists expected");
  return { side, bar };
}

describe("the admin menu (story 175)", () => {
  it("lists every admin page in the side menu, and marks the one open", () => {
    where.path = "/admin/admins";
    render(<AdminMenu counts={{}} />);
    const names = within(lists().side)
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(names).toEqual([
      "Overview",
      "Premium Requests",
      "Students",
      "Consultancies",
      "Consultancy links",
      "Question Bank",
      "Settings",
      "AI Marking",
      "Support",
      "Admins",
    ]);
    expect(within(lists().side).getByRole("link", { name: "Admins" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("keeps four pages and More in the phone's bottom bar, and marks More for a page behind it", () => {
    where.path = "/admin/settings";
    render(<AdminMenu counts={{}} />);
    const bar = lists().bar;
    expect(
      within(bar)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Overview", "Requests", "Students", "Tests"]);
    expect(within(bar).getByRole("button", { name: /More/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("shows a waiting count in words beside its page, and adds the hidden ones to More", () => {
    where.path = "/admin";
    render(<AdminMenu counts={{ requests: 3, links: 2, support: 4 }} />);
    expect(
      within(lists().side).getByRole("link", { name: "Premium Requests, 3 waiting" }),
    ).toBeInTheDocument();
    expect(
      within(lists().bar).getByRole("button", { name: "More, 6 waiting" }),
    ).toBeInTheDocument();
  });

  it("shows no count when there is nothing waiting", () => {
    where.path = "/admin";
    render(<AdminMenu counts={{ requests: 0 }} />);
    expect(
      within(lists().side).getByRole("link", { name: "Premium Requests" }),
    ).toBeInTheDocument();
  });

  it("opens every page from More, and closes with Escape", () => {
    where.path = "/admin";
    render(<AdminMenu counts={{}} />);
    fireEvent.click(within(lists().bar).getByRole("button", { name: "More" }));
    const sheet = screen.getByRole("dialog", { name: "Menu" });
    expect(within(sheet).getAllByRole("link")).toHaveLength(10);
    fireEvent.keyDown(sheet, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
