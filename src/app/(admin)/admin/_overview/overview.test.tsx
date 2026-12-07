import { render, screen, within } from "@testing-library/react";

import { NeedsToday, OverviewFigures } from "./overview";
import type { Figure, TodayItem } from "./words";

// Ticket 43 (stories 180 and 181; decision 128; prototype: Admin, Overview): the figures, each a
// link to its list with the ones needing an Admin marked in words and an arrow, then "Needs you
// today" with one button a row, or a calm line.

const FIGURES: readonly Figure[] = [
  { label: "Students", value: 1340, href: "/admin/students", needs: false },
  { label: "Premium Requests waiting", value: 3, href: "/admin/requests", needs: true },
  { label: "Failed Markings", value: 0, href: "/admin/marking", needs: true },
];

const ITEMS: readonly TodayItem[] = [
  {
    icon: "requests",
    title: "3 Premium Requests waiting",
    line: "Oldest: Sita Rai, Max, sent 3 Dec 2026",
    href: "/admin/requests?open=req-1",
    go: "Review",
  },
  {
    icon: "links",
    title: "1 Consultancy link waiting",
    line: "Oldest: <img src=x onerror=alert(1)>, Himal",
    href: "/admin/links",
    go: "Review",
  },
];

describe("the figures (story 180)", () => {
  it("opens each figure's list, each with its arrow, saying which need an Admin; no charts", () => {
    const { container } = render(<OverviewFigures figures={FIGURES} />);
    const links = screen.getAllByRole("link");
    expect(
      links.map((link) => [link.getAttribute("aria-label"), link.getAttribute("href")]),
    ).toEqual([
      ["Students: 1340. Open", "/admin/students"],
      ["Premium Requests waiting: 3, needs you. Open", "/admin/requests"],
      ["Failed Markings: 0. Open", "/admin/marking"],
    ]);
    expect(links[0]).toHaveTextContent("1,340Students");
    expect(links[1]).toHaveAttribute("data-needs", "true");
    expect(links[1]?.querySelector("svg")).not.toBeNull();
    expect(links[2]).not.toHaveAttribute("data-needs");
    // Every figure opens its list, so every one shows the arrow (owner, 6 December 2026).
    for (const link of links) expect(link.querySelector("svg")).not.toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
  });
});

describe("needs you today (story 181)", () => {
  it("lists each item with one way in, people's text shown as plain text", () => {
    const { container } = render(<NeedsToday items={ITEMS} />);
    expect(screen.getByRole("heading", { name: "Needs you today" })).toBeInTheDocument();
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    const review = within(rows[0] ?? document.body).getByRole("link");
    expect(review).toHaveAccessibleName("Review: 3 Premium Requests waiting");
    expect(review).toHaveAttribute("href", "/admin/requests?open=req-1");
    expect(rows[1]).toHaveTextContent("Oldest: <img src=x onerror=alert(1)>, Himal");
    expect(container.querySelector("img")).toBeNull();
  });

  it("says so calmly when nothing waits", () => {
    render(<NeedsToday items={[]} />);
    expect(screen.getByText("Nothing needs an Admin right now.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
