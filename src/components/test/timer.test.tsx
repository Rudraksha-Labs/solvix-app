import { act, fireEvent, render, screen } from "@testing-library/react";

import { ChoiceOptions } from "./choice-options";
import { clockWords, urgencyOf } from "./clock";
import { SavingSign } from "./saving-sign";
import { Timer } from "./timer";

// Ticket 19 (stories 72 to 75; design system 10.9 and 10.10; ADR 0004): the countdown is drawn
// from the server's deadline and the server's time, never the device's clock; its warnings carry
// words; the saving sign says what happened; a chosen option is a radio, chosen by the Student.

const MINUTE = 60 * 1000;
const SERVER_NOW = Date.UTC(2026, 11, 10, 6, 0, 0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the timer", () => {
  it("counts down from the server's deadline whatever the device's clock says", () => {
    vi.setSystemTime(new Date("1999-01-01T00:00:00Z"));
    render(
      <Timer
        deadline={SERVER_NOW + 10 * MINUTE}
        serverNow={SERVER_NOW}
        minutes={60}
        onZero={vi.fn()}
      />,
    );
    expect(screen.getByRole("timer", { name: "Time left" })).toHaveTextContent("10:00");
    act(() => {
      vi.advanceTimersByTime(61 * 1000);
    });
    expect(screen.getByRole("timer")).toHaveTextContent("8:59");
  });

  it("warns in the last five minutes and the last minute, in words", () => {
    render(
      <Timer
        deadline={SERVER_NOW + 5 * MINUTE}
        serverNow={SERVER_NOW}
        minutes={60}
        onZero={vi.fn()}
      />,
    );
    const timer = screen.getByRole("timer");
    expect(timer).toHaveAttribute("data-u", "five");
    expect(timer).toHaveTextContent("5 min left");
    act(() => {
      vi.advanceTimersByTime(4 * MINUTE + 1000);
    });
    expect(timer).toHaveAttribute("data-u", "one");
    expect(timer).toHaveTextContent("Last minute");
  });

  it("says zero once", () => {
    const onZero = vi.fn();
    render(
      <Timer deadline={SERVER_NOW + 2000} serverNow={SERVER_NOW} minutes={5} onZero={onZero} />,
    );
    act(() => {
      vi.advanceTimersByTime(10 * 1000);
    });
    expect(onZero).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("timer")).toHaveTextContent("0:00");
  });

  it("writes the time and its warnings", () => {
    expect(clockWords(65 * MINUTE)).toBe("1:05:00");
    expect(clockWords(299_001)).toBe("5:00");
    expect(clockWords(-5)).toBe("0:00");
    expect(urgencyOf(4 * MINUTE, 5)).toBeNull();
    expect(urgencyOf(4 * MINUTE, 60)).toBe("five");
    expect(urgencyOf(MINUTE, 5)).toBe("one");
    expect(urgencyOf(6 * MINUTE, 60)).toBeNull();
  });
});

describe("the saving sign", () => {
  it("is a status that says each state in words", () => {
    const { rerender } = render(<SavingSign status="ready" />);
    expect(screen.getByRole("status")).toHaveTextContent("Answers save as you go");
    rerender(<SavingSign status="saved" />);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    rerender(<SavingSign status="offline" />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Offline: answers are kept on this device",
    );
    rerender(<SavingSign status="retrying" />);
    expect(screen.getByRole("status")).toHaveTextContent("Not saved yet: trying again");
  });
});

describe("Multiple Choice", () => {
  it("is a group of radios named by its question, chosen by the Student", () => {
    const onChoose = vi.fn();
    render(
      <ChoiceOptions
        number={4}
        prompt="Why do markets open late?"
        options={[
          { id: "A", text: "<b>Cooler</b>" },
          { id: "B", text: "Busier" },
        ]}
        chosen="B"
        onChoose={onChoose}
      />,
    );
    expect(screen.getByRole("radiogroup")).toHaveAccessibleName(
      /Question 4:\s*Why do markets open late\?/,
    );
    expect(screen.getByRole("radio", { name: "B Busier" })).toBeChecked();
    expect(screen.getByText("<b>Cooler</b>")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "A <b>Cooler</b>" }));
    expect(onChoose).toHaveBeenCalledWith("A");
  });
});
