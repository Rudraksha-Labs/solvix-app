import { fireEvent, render, screen } from "@testing-library/react";

import { ChoiceOptions } from "./choice-options";
import { flagLabel } from "./flag-button";
import { Question } from "./question";
import { QuestionStrip, squareLabel, stepFrom } from "./question-strip";
import { choiceWords, ThreeChoices } from "./three-choices";

// Tickets 19 and 20 (stories 84, 90, 91 and 272; design system 10.10): the parts of a question
// in a running test, shared by Reading and Listening. A question has its number, prompt and flag;
// Multiple Choice is a group of radios; a choice of three saves the Standard Test Format's value
// and shows it in sentence case; the strip says each question's state and goes to it.

function shownQuestion(flagged = false) {
  const onFlag = vi.fn();
  const onChoose = vi.fn();
  render(
    <Question number={4} prompt="Why do markets open late?" flagged={flagged} onFlag={onFlag}>
      <ChoiceOptions
        number={4}
        options={[
          { id: "A", text: "<b>Cooler</b>" },
          { id: "B", text: "Busier" },
        ]}
        chosen="B"
        onChoose={onChoose}
      />
    </Question>,
  );
  return { onFlag, onChoose };
}

describe("Multiple Choice", () => {
  it("is a group of radios named by its question, chosen by the Student", () => {
    const { onChoose } = shownQuestion();
    expect(screen.getByRole("radiogroup")).toHaveAccessibleName(
      /Question 4:\s*Why do markets open late\?/,
    );
    expect(screen.getByRole("radio", { name: "B Busier" })).toBeChecked();
    expect(screen.getByText("<b>Cooler</b>")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "A <b>Cooler</b>" }));
    expect(onChoose).toHaveBeenCalledWith("A");
  });
});

describe("the flag on a question", () => {
  it("says what it does and is pressed to flag the question", () => {
    const { onFlag } = shownQuestion();
    const flag = screen.getByRole("button", { name: "Flag question 4 to come back to" });
    expect(flag).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(flag);
    expect(onFlag).toHaveBeenCalledWith(4);
  });

  it("shows when the question is flagged", () => {
    shownQuestion(true);
    expect(screen.getByRole("button", { name: flagLabel(4) })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

describe("a choice of three", () => {
  it.each([
    [
      ["TRUE", "FALSE", "NOT GIVEN"],
      ["True", "False", "Not given"],
    ],
    [
      ["YES", "NO", "NOT GIVEN"],
      ["Yes", "No", "Not given"],
    ],
  ])("offers %j as three radios in sentence case", (values, words) => {
    const onChoose = vi.fn();
    render(<ThreeChoices number={2} values={values} chosen={undefined} onChoose={onChoose} />);
    expect(
      screen.getAllByRole("radio").map((radio) => radio.closest("label")?.textContent),
    ).toEqual(words);
    fireEvent.click(screen.getByRole("radio", { name: "Not given" }));
    expect(onChoose).toHaveBeenCalledWith("NOT GIVEN");
  });

  it("shows the one chosen", () => {
    render(
      <ThreeChoices
        number={2}
        values={["TRUE", "FALSE", "NOT GIVEN"]}
        chosen="FALSE"
        onChoose={vi.fn()}
      />,
    );
    expect(screen.getByRole("radio", { name: "False" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "True" })).not.toBeChecked();
  });

  it("writes a value in sentence case", () => {
    expect(choiceWords("NOT GIVEN")).toBe("Not given");
    expect(choiceWords("YES")).toBe("Yes");
  });
});

describe("the question strip", () => {
  function shownStrip(current: number | null = 2) {
    const onGo = vi.fn();
    render(
      <QuestionStrip
        numbers={[1, 2, 3, 4]}
        answered={new Set([1, 3])}
        flagged={new Set([3, 4])}
        current={current}
        onGo={onGo}
      />,
    );
    return onGo;
  }

  it("has one square for each question, each saying its state", () => {
    shownStrip();
    const strip = screen.getByRole("navigation", { name: "Questions" });
    expect(strip.querySelectorAll("button")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Question 1, answered" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Question 2, not answered" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Question 3, answered, flagged" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Question 4, not answered, flagged" }),
    ).toBeInTheDocument();
  });

  it("marks the current question and goes to a question when pressed", () => {
    const onGo = shownStrip();
    expect(screen.getByRole("button", { name: /^Question 2,/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: /^Question 4,/ }));
    expect(onGo).toHaveBeenCalledWith(4);
  });

  it("goes to the question before and after the current one", () => {
    const onGo = shownStrip();
    fireEvent.click(screen.getByRole("button", { name: "Previous question" }));
    fireEvent.click(screen.getByRole("button", { name: "Next question" }));
    expect(onGo.mock.calls).toEqual([[1], [3]]);
  });

  it("cannot go back from the first question", () => {
    shownStrip(1);
    expect(screen.getByRole("button", { name: "Previous question" })).toBeDisabled();
  });

  it("steps through the questions, starting at the first", () => {
    expect(stepFrom([1, 2, 3], null, 1)).toBe(1);
    expect(stepFrom([1, 2, 3], null, -1)).toBeNull();
    expect(stepFrom([1, 2, 3], 3, 1)).toBeNull();
    expect(stepFrom([1, 2, 3], 2, -1)).toBe(1);
    expect(squareLabel(7, true, true)).toBe("Question 7, answered, flagged");
  });
});
