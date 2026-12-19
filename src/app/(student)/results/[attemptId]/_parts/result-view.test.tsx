import { render, screen, within } from "@testing-library/react";

import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import type { ReadingResult, ResultQuestion } from "@/modules/results";

import { ResultView } from "./result-view";
import type { ResultShown } from "./shown";

// Ticket 23 (stories 118 to 126, 135, 136 and 273; prototype: Result: Express Mock, Result:
// Reading Module Mock on Plus and on Max): what a Student sees, from what the server built.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function lessMotion(less: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: query.includes("reduce") ? less : false })),
  );
}

const question = (number: number, change: Partial<ResultQuestion> = {}): ResultQuestion => ({
  number,
  type: "multiple_choice",
  prompt: `What was the town in question ${String(number)}?`,
  answer: "B. A market town",
  correctAnswer: "B. A market town",
  right: true,
  reason: null,
  explanation: null,
  whyWrong: null,
  ...change,
});

const WRONG = question(2, { answer: "A. A busy port", right: false });
const OVER = question(3, {
  type: "sentence_completion",
  prompt: "Traders sold …… (3).",
  answer: "the fresh fish here",
  correctAnswer: "(fresh) fish",
  right: false,
  reason: { kind: "word_limit", limit: 2 },
});
const NONE = question(4, { answer: null, right: false });

const EXPRESS: ReadingResult = {
  state: "submitted",
  attemptId: "a",
  testId: "t",
  title: "A short market",
  module: "reading",
  kind: "express",
  trial: false,
  submittedAt: new Date("2026-12-10T06:04:00Z"),
  submittedBy: "student",
  secondsTaken: 250,
  score: { right: 2, total: 5 },
  band: null,
  byType: null,
  explanations: false,
  locked: { band: false, byType: false, explanations: false },
  questions: [question(1), WRONG, OVER, NONE, question(5)],
};

const PLUS: ReadingResult = {
  ...EXPRESS,
  kind: "module",
  title: "Market towns",
  score: { right: 23, total: 40 },
  band: 6,
  byType: [
    { type: "multiple_choice", right: 10, total: 13 },
    { type: "true_false_not_given", right: 6, total: 13 },
  ],
  locked: { band: false, byType: false, explanations: true },
};

const MAX: ReadingResult = {
  ...PLUS,
  explanations: true,
  locked: { band: false, byType: false, explanations: false },
  questions: [
    question(1, { explanation: { text: "It is called a market town.", source: "B" } }),
    {
      ...WRONG,
      whyWrong: "The port closed long ago.",
      explanation: { text: "Why.", source: null },
    },
    OVER,
  ],
};

const NAMES = { band: "Plus", explanations: "Max" };

function show(result: ReadingResult, change: Partial<ResultShown> = {}): void {
  render(<ResultView shown={{ result, target: 7, comesWith: NAMES, ...change }} />);
}

const row = (number: number): HTMLElement => {
  const answers = screen.getByRole("region", { name: "Your answers" });
  const rows = within(answers).getAllByRole("listitem");
  const match = rows.find((item) => item.textContent.startsWith(`Question ${String(number)}`));
  if (match === undefined) throw new Error(`no row ${String(number)}`);
  return match;
};

beforeEach(() => {
  lessMotion(false);
  document.documentElement.removeAttribute("data-motion");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("an Express Mock's Result, the same on every Tier (story 120)", () => {
  it("shows a score such as 2 of 5, never a Band Score, with the line saying why", () => {
    show(EXPRESS);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("A short market");
    expect(screen.getByText("Reading · Express Mock")).toBeInTheDocument();
    expect(screen.getByLabelText("2 of 5 correct")).toBeInTheDocument();
    expect(screen.queryByText(/Estimated Band Score/)).toBeNull();
    expect(screen.getByText("A short test cannot estimate a Band Score.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the Tests" })).toHaveAttribute("href", "/tests");
    expect(screen.getByText("4 min 10 s")).toBeInTheDocument();
  });

  it("says the note on three lines: two sentences, then the way to the Tests (decision 182)", () => {
    show(EXPRESS);
    const first = screen.getByText("A short test cannot estimate a Band Score.");
    const note = first.parentElement;
    expect([...(note?.children ?? [])].map((line) => line.textContent)).toEqual([
      "A short test cannot estimate a Band Score.",
      "Take a Module Mock to see one.",
      "Open the Tests",
    ]);
  });

  it("in an Admin's preview, says the line without the way to the Student's Tests (ticket 29)", () => {
    render(
      <ResultView
        shown={{ result: EXPRESS, target: 7, comesWith: NAMES }}
        top={<p>Back to the form</p>}
      />,
    );
    expect(screen.getByText(/A short test cannot estimate a Band Score/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the Tests" })).toBeNull();
  });

  it("has the row of question boxes, each with its word for a screen reader (story 273)", () => {
    show(EXPRESS);
    const pips = within(screen.getByRole("list", { name: "Each question, right or wrong" }));
    expect(pips.getAllByRole("listitem").map((pip) => pip.textContent)).toEqual([
      "Question 1: Correct",
      "Question 2: Wrong",
      "Question 3: Wrong",
      "Question 4: Wrong",
      "Question 5: Correct",
    ]);
  });

  it("shows nothing locked and no way to the Tiers", () => {
    show(EXPRESS);
    expect(screen.queryByRole("link", { name: /Tiers|with Plus|with Max/ })).toBeNull();
    expect(screen.queryByText(/By Question Type/)).toBeNull();
  });
});

describe("each question's row (stories 119, 126 and 273)", () => {
  it("says Correct or Wrong in words, the answer given and the correct answer", () => {
    show(EXPRESS);
    expect(row(1)).toHaveTextContent("Your answerB. A market townCorrect");
    expect(row(1)).toHaveAttribute("data-right", "true");
    expect(row(2)).toHaveTextContent("Your answerA. A busy portWrong");
    expect(row(2)).toHaveTextContent("Correct answerB. A market town");
    expect(row(2)).toHaveAttribute("data-right", "false");
    expect(row(4)).toHaveTextContent("No answer");
  });

  it("gives the word limit's reason on every Tier and kind", () => {
    for (const result of [EXPRESS, PLUS, MAX]) {
      show(result);
      expect(row(3)).toHaveTextContent("Too many words: the answer allows two words.");
      document.body.innerHTML = "";
    }
  });

  it("gives a Short Answer over the limit the same reason (ticket 08)", () => {
    const short = { ...OVER, type: "short_answer", prompt: "What did traders sell?" } as const;
    show({ ...EXPRESS, questions: [short] });
    expect(row(3)).toHaveTextContent("What did traders sell?");
    expect(row(3)).toHaveTextContent("Too many words: the answer allows two words.");
  });

  it.each(HOSTILE_STRINGS)("shows a typed answer as plain text %#", (text) => {
    show({ ...EXPRESS, questions: [question(1, { answer: text, right: false })] });
    expect(row(1)).toHaveTextContent(text);
    expect(document.querySelector("script, img, style")).toBeNull();
  });
});

describe("a Module Mock on Plus (stories 121, 122, 135 and 136)", () => {
  it("shows the estimated Band Score, called an estimate", () => {
    show(PLUS);
    expect(screen.getByLabelText("Estimated Band Score 6.0")).toBeInTheDocument();
    expect(screen.getByText("An estimate, not an official IELTS score.")).toBeInTheDocument();
    expect(screen.getByText("Your target band")).toBeInTheDocument();
  });

  it("breaks the score down by Question Type and names the weakest", () => {
    show(PLUS);
    const card = within(screen.getByRole("region", { name: "By Question Type" }));
    expect(card.getByRole("img", { name: "10 of 13" })).toBeInTheDocument();
    expect(card.getByText("True / False / Not Given", { selector: "b" })).toBeInTheDocument();
  });

  it("shows Max's 'Why this is right' locked under each wrong answer, as a way to the Tiers", () => {
    show(PLUS);
    expect(screen.queryByText("Why this is right")).toBeNull();
    const lock = within(row(2)).getByRole("link", { name: "See why with Max" });
    expect(lock).toHaveAttribute("href", "/tiers");
    expect(within(row(1)).queryByRole("link")).toBeNull();
  });
});

describe("a Module Mock whose Tier did not include the Band Score (story 136)", () => {
  const LOCKED: ReadingResult = {
    ...PLUS,
    band: null,
    byType: null,
    locked: { band: true, byType: true, explanations: true },
  };

  it("wraps the Band Score and the breakdown, each a way to the Tiers", () => {
    show(LOCKED);
    expect(screen.getByText("?.?")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Your estimated Band Score comes with Plus" }),
    ).toHaveAttribute("href", "/tiers");
    expect(
      screen.getByText("23 of 40 right. Plus turns that into a Band Score."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the Tiers" })).toHaveAttribute("href", "/tiers");
    expect(screen.getByRole("link", { name: /Breakdown by Question Type/ })).toHaveAttribute(
      "href",
      "/tiers",
    );
  });

  it("locks nothing when no Tier includes it", () => {
    show(LOCKED, { comesWith: { band: null, explanations: null } });
    expect(screen.queryByRole("link", { name: /Tiers|with/ })).toBeNull();
    expect(screen.getByText("23 of 40 right.")).toBeInTheDocument();
  });
});

describe("a Module Mock on Max (stories 123 and 124)", () => {
  it("adds why the answer is right, with where it is found, and why a choice is wrong", () => {
    show(MAX);
    expect(row(1)).toHaveTextContent("Why this is rightIt is called a market town. (paragraph B)");
    expect(row(2)).toHaveTextContent("Why your answer is wrongThe port closed long ago.");
    expect(within(row(3)).queryByText("Why this is right")).toBeNull();
    expect(screen.queryByRole("link", { name: /See why/ })).toBeNull();
  });
});

// Ticket 07: the matching types on Plus (their names in the breakdown) and on Max (a wrong
// letter's own reason).
describe("Matching Information and Matching Features on a Result", () => {
  const LETTER = question(6, {
    type: "matching_information",
    prompt: "a request for smoother roads",
    answer: "Paragraph A",
    correctAnswer: "Paragraph B",
    right: false,
  });
  const FEATURE = question(7, {
    type: "matching_features",
    prompt: "Roads were improved.",
    answer: "C. Chen Li",
    correctAnswer: "C. Chen Li",
  });
  const byType = [
    { type: "matching_information", right: 3, total: 5 },
    { type: "matching_features", right: 4, total: 4 },
  ] as const;

  it("names them in the breakdown on Plus, and shows the letters with their text", () => {
    show({ ...PLUS, byType, questions: [LETTER, FEATURE] });
    expect(screen.getAllByText("Matching Information").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Matching Features").length).toBeGreaterThan(0);
    expect(row(6)).toHaveTextContent("Paragraph A");
    expect(row(6)).toHaveTextContent("Paragraph B");
    expect(row(7)).toHaveTextContent("C. Chen Li");
    expect(within(row(6)).queryByText("Why your answer is wrong")).toBeNull();
  });

  it("gives a wrong letter's reason on Max", () => {
    const wrong = {
      ...LETTER,
      whyWrong: "Paragraph A is about who first owned bicycles.",
      explanation: { text: "Councils were asked for smooth roads.", source: "B" },
    };
    show({ ...MAX, byType, questions: [wrong, FEATURE] });
    expect(row(6)).toHaveTextContent(
      "Why your answer is wrongParagraph A is about who first owned bicycles.",
    );
    expect(row(6)).toHaveTextContent("Why this is rightCouncils were asked for smooth roads.");
  });
});

// Ticket 09 (story 73): the diagram again, above the answers, described by its instruction.
describe("a Result with a diagram", () => {
  const diagram = {
    numbers: [4, 5],
    instruction: "Label the diagram of a roof garden.",
    image: "https://files.example/roof.png?signature=short",
  };

  it("shows each diagram, named by its questions, before the answers", () => {
    show(EXPRESS, { diagrams: [diagram] });
    const section = screen.getByRole("region", { name: "The diagram for questions 4 to 5" });
    expect(
      within(section).getByRole("img", { name: "Label the diagram of a roof garden." }),
    ).toBeInTheDocument();
    const answers = screen.getByRole("region", { name: "Your answers" });
    expect(
      section.compareDocumentPosition(answers) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("says so when the diagram cannot be had", () => {
    show(EXPRESS, { diagrams: [{ ...diagram, image: null }] });
    expect(screen.getByText("The diagram did not load.")).toBeInTheDocument();
  });

  it("shows no diagram section for a Test without one", () => {
    show(EXPRESS);
    expect(screen.queryByRole("region", { name: /The diagram/ })).toBeNull();
  });
});

describe("the reveal (design system 11.1 and 11.7)", () => {
  it("is complete at once with less motion: final numbers and no confetti", () => {
    lessMotion(true);
    show(PLUS);
    expect(screen.getByLabelText("Estimated Band Score 6.0")).toHaveTextContent("6.0");
    show(EXPRESS);
    expect(screen.getByLabelText("2 of 5 correct")).toHaveTextContent("2of5");
    expect(document.querySelector("canvas")).toBeNull();
  });

  it("is complete at once when the Student turned Animations off", () => {
    document.documentElement.setAttribute("data-motion", "off");
    show(EXPRESS);
    expect(screen.getByLabelText("2 of 5 correct")).toHaveTextContent("2of5");
  });

  it("counts the score up from nothing when movement is allowed", () => {
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 1),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    show(EXPRESS);
    expect(screen.getByLabelText("2 of 5 correct")).toHaveTextContent("0of5");
  });

  it("says when the clock submitted the answers", () => {
    show({ ...EXPRESS, submittedBy: "clock" });
    expect(screen.getByText(/The time ran out/)).toBeInTheDocument();
  });
});
