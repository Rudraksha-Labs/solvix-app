import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ThemeSwitch } from "./theme-switch";

type Transition = (update: () => void) => { finished: Promise<void>; ready: Promise<void> };

function stubDevice({ dark = false, lessMotion = false } = {}): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("dark") ? dark : query.includes("reduce") ? lessMotion : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function stubTransition(
  finished: Promise<void> = Promise.resolve(),
): ReturnType<typeof vi.fn<Transition>> {
  const transition = vi.fn<Transition>((update) => {
    update();
    return { finished, ready: Promise.resolve() };
  });
  Object.defineProperty(document, "startViewTransition", {
    value: transition,
    configurable: true,
    writable: true,
  });
  return transition;
}

afterEach(() => {
  document.documentElement.className = "";
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-theme-changing");
  document.documentElement.removeAttribute("data-motion");
  Reflect.deleteProperty(document, "startViewTransition");
});

describe("the light and dark switch (story 46, design system 10.18)", () => {
  it("stays in step with the other switch on the page (Settings › Appearance, story 22)", async () => {
    stubDevice({ dark: false });
    render(
      <>
        <ThemeSwitch onChoose={() => Promise.resolve()} />
        <ThemeSwitch onChoose={() => Promise.resolve()} />
      </>,
    );
    const [top] = screen.getAllByRole("button", { name: "Switch to dark theme" });
    if (top === undefined) throw new Error("no switch");
    fireEvent.click(top);
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Switch to light theme" })).toHaveLength(2);
    });
  });

  it("is light until chosen, even on a dark device, then switches and remembers the choice", () => {
    stubDevice({ dark: true });
    const choose = vi.fn(() => Promise.resolve());
    render(<ThemeSwitch onChoose={choose} />);
    const button = screen.getByRole("button", { name: "Switch to dark theme" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(button);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(screen.getByRole("button", { name: "Switch to light theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(choose).toHaveBeenCalledWith({ theme: "dark" });
  });

  it("starts from a theme already chosen", () => {
    stubDevice({ dark: false });
    document.documentElement.setAttribute("data-theme", "dark");
    render(<ThemeSwitch onChoose={() => Promise.resolve()} />);
    expect(screen.getByRole("button", { name: "Switch to light theme" })).toBeInTheDocument();
  });

  it("spreads the new theme as a ripple when movement is allowed", () => {
    stubDevice();
    const transition = stubTransition();
    render(<ThemeSwitch onChoose={() => Promise.resolve()} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(transition).toHaveBeenCalledTimes(1);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  it.each([
    ["the device asks for less motion", { lessMotion: true }, null],
    ["animations are switched off", {}, "off"],
  ])("changes at once, with no ripple, when %s", (_case, device, motion) => {
    stubDevice(device);
    if (motion !== null) document.documentElement.setAttribute("data-motion", motion);
    const transition = stubTransition();
    render(<ThemeSwitch onChoose={() => Promise.resolve()} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(transition).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  it("has no ripple inside a test in progress (story 262)", () => {
    stubDevice();
    const transition = stubTransition();
    render(
      <div data-running-test>
        <ThemeSwitch onChoose={() => Promise.resolve()} />
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(transition).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });
});

describe("the switch never flickers (story 278, design system 11.5)", () => {
  function frames(): void {
    vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) => {
      step(0);
      return 0;
    });
  }

  it("pauses colour transitions during the ripple and draws the switch above it", async () => {
    stubDevice();
    frames();
    let end = (): void => undefined;
    stubTransition(
      new Promise<void>((resolve) => {
        end = resolve;
      }),
    );
    render(<ThemeSwitch onChoose={() => Promise.resolve()} />);
    const button = screen.getByRole("button", { name: "Switch to dark theme" });
    fireEvent.click(button);
    expect(document.documentElement).toHaveClass("theme-switching");
    expect(button.style.viewTransitionName).toBe("theme-switch");
    end();
    await waitFor(() => {
      expect(document.documentElement).not.toHaveClass("theme-switching");
    });
    expect(button.style.viewTransitionName).toBe("");
  });

  it("lets a second press wait for the first ripple", () => {
    stubDevice();
    frames();
    const transition = stubTransition(new Promise<void>(() => undefined));
    const choose = vi.fn(() => Promise.resolve());
    render(<ThemeSwitch onChoose={choose} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(transition).toHaveBeenCalledTimes(1);
    expect(choose).toHaveBeenCalledTimes(1);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  it("pauses colour transitions for an instant change too, and turns them back on", () => {
    stubDevice({ lessMotion: true });
    frames();
    render(<ThemeSwitch onChoose={() => Promise.resolve()} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement).not.toHaveClass("theme-switching");
  });
});
