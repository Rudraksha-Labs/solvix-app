import { act, fireEvent, render, screen } from "@testing-library/react";

import { RequestBanner } from "./request-banner";
import type { BannerShown } from "./words";

// Ticket 38 (story 51; design system 10.22): the banner of a decided Premium Request is recorded
// seen as soon as it is shown, and goes when dismissed or when the Student leaves the page.

const where = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => where.path }));

const APPROVED: BannerShown = {
  requestId: "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f",
  approved: true,
  title: "Your Premium Request was approved.",
  text: "You are on Max until 5 Jan 2027. Module Mocks are open.",
  go: { label: "Open the Tests", href: "/tests" },
};

beforeEach(() => {
  where.path = "/";
});

describe("the banner of a decided Premium Request", () => {
  it("says the decision with an icon and words, a way on, and records it seen once", () => {
    const seen = vi.fn(() => Promise.resolve());
    const { rerender } = render(<RequestBanner shown={APPROVED} seen={seen} />);
    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent(
      "Your Premium Request was approved. You are on Max until 5 Jan 2027. Module Mocks are open.",
    );
    expect(banner).toHaveAttribute("data-kind", "ok");
    expect(screen.getByRole("link", { name: "Open the Tests" })).toHaveAttribute("href", "/tests");
    rerender(<RequestBanner shown={APPROVED} seen={seen} />);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith({ requestId: APPROVED.requestId });
  });

  it("marks a refusal as a warning, not as success", () => {
    render(
      <RequestBanner
        shown={{ ...APPROVED, approved: false, go: { label: "See why", href: "/tiers/request" } }}
        seen={() => Promise.resolve()}
      />,
    );
    expect(screen.getByRole("status")).toHaveAttribute("data-kind", "no");
    expect(screen.getByRole("link", { name: "See why" })).toHaveAttribute("href", "/tiers/request");
  });

  it("goes when dismissed", () => {
    render(<RequestBanner shown={APPROVED} seen={() => Promise.resolve()} />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("goes when the Student leaves the page, and does not come back", () => {
    const { rerender } = render(<RequestBanner shown={APPROVED} seen={() => Promise.resolve()} />);
    where.path = "/tests";
    act(() => {
      rerender(<RequestBanner shown={APPROVED} seen={() => Promise.resolve()} />);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("stays quiet when recording it fails", () => {
    render(<RequestBanner shown={APPROVED} seen={() => Promise.reject(new Error("offline"))} />);
    expect(screen.getByRole("status")).toBeVisible();
  });
});
