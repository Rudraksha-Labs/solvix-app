import { fireEvent, render, screen } from "@testing-library/react";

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

function stubTransition(): ReturnType<typeof vi.fn<Transition>> {
  const transition = vi.fn<Transition>((update) => {
    update();
    return { finished: Promise.resolve(), ready: Promise.resolve() };
  });
  Object.defineProperty(document, "startViewTransition", {
    value: transition,
    configurable: true,
    writable: true,
  });
  return transition;
}

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-motion");
  Reflect.deleteProperty(document, "startViewTransition");
});

describe("the light and dark switch (story 46, design system 10.18)", () => {
  it("follows the device until chosen, then switches and remembers the choice", () => {
    stubDevice({ dark: true });
    const choose = vi.fn(() => Promise.resolve());
    render(<ThemeSwitch onChoose={choose} />);
    const button = screen.getByRole("button", { name: "Switch to light theme" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button);
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(screen.getByRole("button", { name: "Switch to dark theme" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(choose).toHaveBeenCalledWith({ theme: "light" });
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
});
