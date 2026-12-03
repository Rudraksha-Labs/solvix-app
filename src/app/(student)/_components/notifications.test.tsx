import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { Bell } from "./bell";
import { MarkAllButton } from "./mark-all-button";
import { NotificationRow } from "./notification-row";
import type { ShownNotification } from "./shown-notification";

// Ticket 11 (stories 48 and 49; design system 10.16): the bell, its panel, a notification's row
// and "Mark all as read".

const actions = vi.hoisted(() => ({
  openNotification: vi.fn(() => Promise.resolve({ ok: true, data: { found: true } })),
  markAllNotificationsRead: vi.fn(() => Promise.resolve({ ok: true, data: { marked: 2 } })),
}));
const nav = vi.hoisted(() => ({ path: "/", push: vi.fn() }));
vi.mock("../notifications/actions", () => actions);
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ push: nav.push, refresh: vi.fn() }),
}));

function shown(n: number, unread = true): ShownNotification {
  return {
    id: `00000000-0000-4000-8000-00000000000${String(n)}`,
    kind: "marking",
    title: `Your Writing result is ready ${String(n)}`,
    text: "Academic Writing 1 has been marked.",
    link: "/results",
    when: "Today, 11:05",
    at: "2026-12-03T05:20:00.000Z",
    unread,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  nav.path = "/";
});

describe("the bell (story 48)", () => {
  it("carries the unread count on its corner and in its label", () => {
    render(<Bell unread={3} latest={[shown(1)]} />);
    const [link] = screen.getAllByRole("link", { name: "Notifications, 3 unread" });
    expect(link).toHaveAttribute("href", "/notifications");
    expect(screen.getAllByText("3")[0]).toHaveAttribute("aria-hidden", "true");
  });

  it("shows no count at zero, and 9+ above nine", () => {
    const { rerender } = render(<Bell unread={0} latest={[]} />);
    expect(screen.getAllByLabelText("Notifications, none unread").length).toBeGreaterThan(0);
    expect(screen.queryByText("0")).toBeNull();
    rerender(<Bell unread={12} latest={[]} />);
    expect(screen.getAllByText("9+").length).toBeGreaterThan(0);
  });

  it("opens a small panel on a computer with the latest few and See all", () => {
    render(<Bell unread={2} latest={[shown(1), shown(2, false)]} />);
    const summary = screen.getByText((_, element) => element?.tagName === "SUMMARY");
    fireEvent.click(summary);
    const panel = screen.getByRole("region", { name: "Latest notifications" });
    expect(
      within(panel).getAllByRole("link", { name: /Your Writing result is ready/ }),
    ).toHaveLength(2);
    expect(within(panel).getByRole("link", { name: "See all" })).toHaveAttribute(
      "href",
      "/notifications",
    );
  });

  it("says so in the panel when there is nothing yet", () => {
    render(<Bell unread={0} latest={[]} />);
    expect(screen.getByText("Nothing to tell you yet.")).toBeInTheDocument();
  });

  it("is only the sunk link on the Notifications page itself", () => {
    nav.path = "/notifications";
    render(<Bell unread={1} latest={[shown(1)]} />);
    const link = screen.getByRole("link", { name: "Notifications, 1 unread" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("region", { name: "Latest notifications" })).toBeNull();
  });
});

describe("a notification's row (story 49)", () => {
  it("shows the kind, when, the title and the text, and says New for an unread one", () => {
    render(<NotificationRow item={shown(1)} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/results");
    expect(link).toHaveTextContent("New, unread");
    expect(link).toHaveTextContent("Marking · Today, 11:05");
    expect(link).toHaveTextContent("Academic Writing 1 has been marked.");
    expect(link).toHaveAttribute("data-read", "false");
  });

  it("has no New tag once read", () => {
    render(<NotificationRow item={shown(1, false)} />);
    expect(screen.getByRole("link")).not.toHaveTextContent("New");
    expect(screen.getByRole("link")).toHaveAttribute("data-read", "true");
  });

  it("marks it read, then goes where it points", async () => {
    render(<NotificationRow item={shown(1)} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("link"));
      await Promise.resolve();
    });
    expect(actions.openNotification).toHaveBeenCalledWith({ id: shown(1).id });
    expect(nav.push).toHaveBeenCalledWith("/results");
  });

  it("leaves a press for a new tab alone", () => {
    render(<NotificationRow item={shown(1)} />);
    fireEvent.click(screen.getByRole("link"), { ctrlKey: true });
    expect(actions.openNotification).not.toHaveBeenCalled();
  });
});

describe("Mark all as read (story 49)", () => {
  it("marks them all", async () => {
    render(<MarkAllButton unread={2} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
      await Promise.resolve();
    });
    expect(actions.markAllNotificationsRead).toHaveBeenCalledWith({});
  });

  it("is disabled when nothing is unread", () => {
    render(<MarkAllButton unread={0} />);
    const button = screen.getByRole("button", { name: "Mark all as read" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    expect(actions.markAllNotificationsRead).not.toHaveBeenCalled();
  });
});
