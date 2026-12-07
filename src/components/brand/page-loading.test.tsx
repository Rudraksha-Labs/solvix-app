import { act, render, screen } from "@testing-library/react";

import { PageLoading, SLOW_AFTER_MS, Splash, SPLASH_MS } from "./page-loading";

// Loading (owner, 7 December 2026): a page opened from inside Solvix shows its placeholder, and
// the loader only once it has taken more than a second; a whole reload shows the loader for two
// seconds over everything.

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a page that is coming", () => {
  it("shows its placeholder for a second, then the loader", () => {
    render(
      <PageLoading>
        <p>placeholder</p>
      </PageLoading>,
    );
    expect(screen.getByText("placeholder")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading" })).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(SLOW_AFTER_MS);
    });
    expect(screen.queryByText("placeholder")).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });
});

describe("the reload splash", () => {
  it("shows for two seconds, then goes", () => {
    render(<Splash />);
    expect(screen.getByTestId("splash")).toHaveTextContent("Loading");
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
