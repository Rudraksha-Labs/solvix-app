import { act, render, screen } from "@testing-library/react";

import { PageLoading, Splash, SPLASH_MS } from "./page-loading";

// Loading: a page opened from inside Solvix shows the loader at once (owner, 8 December 2026,
// decision 192); a whole reload shows the loader for two seconds over everything.

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a page that is coming", () => {
  it("shows the loader at once, with no wait (owner, 8 December 2026)", () => {
    render(<PageLoading />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });
});

describe("the reload splash", () => {
  it("shows for two seconds, then goes", () => {
    render(<Splash />);
    expect(screen.getByTestId("splash")).toHaveTextContent("Getting it ready…");
    act(() => {
      vi.advanceTimersByTime(SPLASH_MS - 1);
    });
    expect(screen.getByTestId("splash")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByTestId("splash")).not.toBeInTheDocument();
  });
});
