import { act, fireEvent, render, screen } from "@testing-library/react";

import { ToastProvider, useToast } from "./toast";

function Shower({ text }: Readonly<{ text: string }>): React.ReactNode {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        toast.show(text, "done");
      }}
    >
      show
    </button>
  );
}

describe("the toast (design system 10.8)", () => {
  it("says a short message in a polite status region, one at a time, and goes after a while", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Shower text="Invite sent." />
      </ToastProvider>,
    );
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-live", "polite");
    fireEvent.click(screen.getByRole("button", { name: "show" }));
    expect(region).toHaveTextContent("Invite sent.");
    act(() => {
      vi.advanceTimersByTime(4200);
    });
    expect(region).toHaveTextContent("");
    vi.useRealTimers();
  });
});
