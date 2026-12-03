import { render, screen, within } from "@testing-library/react";

import { navItemFor } from "./nav";
import { StudentNav } from "./student-nav";

const where = vi.hoisted(() => ({ path: "/" }));

vi.mock("next/navigation", () => ({ usePathname: () => where.path }));

describe("the Student navigation (story 42, design system 10.14)", () => {
  it("is Home, Tests, Results and Progress, with no Premium tab", () => {
    render(<StudentNav />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Home", "/"],
      ["Tests", "/tests"],
      ["Results", "/results"],
      ["Progress", "/progress"],
    ]);
  });

  it("marks the page open, with the sliding outline behind it", () => {
    where.path = "/results";
    render(<StudentNav />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Results" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getAllByRole("link", { current: "page" })).toHaveLength(1);
    expect(nav.querySelector("[data-nav-marker]")).not.toBeNull();
  });

  it("marks no tab on a page outside the four", () => {
    where.path = "/settings";
    render(<StudentNav />);
    expect(screen.queryAllByRole("link", { current: "page" })).toHaveLength(0);
  });
});

describe("which tab a page belongs to", () => {
  it.each([
    ["/", "home"],
    ["/tests", "tests"],
    ["/tests/reading-1", "tests"],
    ["/results/abc", "results"],
    ["/progress", "progress"],
    ["/settings", undefined],
    ["/testsuite", undefined],
  ])("%s is %s", (path, id) => {
    expect(navItemFor(path)?.id).toBe(id);
  });
});
