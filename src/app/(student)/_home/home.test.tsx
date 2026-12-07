import { render, screen, within } from "@testing-library/react";

import type { ListedTest } from "@/modules/question-bank";

import { Greeting, type GreetingShown } from "./greeting";
import { LaterShelf } from "./later-shelf";
import { ModuleTiles } from "./module-tiles";
import { placeLight, PointerLight } from "./pointer-light";
import { TierAdds } from "./tier-adds";
import { FirstMock, PickCard } from "./today";
import type { AddsView } from "./view";

// Ticket 33 (stories 32 to 41, 276 and 279; decisions 121, 130, 137 and 141; prototype: Home):
// the greeting with the goal, today's pick and the first mock, the Module tiles,
// what Plus and Max add, the "Coming soon" shelf, and the light under the pointer.

const GREETING: GreetingShown = {
  name: "Sita Gurung",
  hasResults: true,
  goal: { targetBand: 7, examDate: "2027-03-14" },
};

const TEST: ListedTest = {
  ...{ id: "t-1", title: "Two rivers", module: "writing", kind: "module" },
  ...{ minutes: 60, size: "2 tasks" },
};

describe("the greeting (stories 32, 33 and 279)", () => {
  it("says hello by first name, with the exam date and the goal side by side, and no Tier", () => {
    render(<Greeting shown={GREETING} />);
    expect(screen.getByRole("heading", { level: 1, name: "Hello, Sita" })).toBeVisible();
    const exam = screen.getByRole("link", { name: "Your exam: 14 Mar 2027" });
    const goal = screen.getByRole("link", { name: "Your goal: band 7.0" });
    expect(exam).toHaveAttribute("href", "/progress");
    expect(exam).toHaveTextContent("Your exam14 Mar 2027");
    expect(goal).toHaveTextContent("Your goalBand 7.0");
    expect(exam.compareDocumentPosition(goal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/Your Tier|until/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Your board is empty/)).not.toBeInTheDocument();
  });

  it("shows only the pill that is set", () => {
    const { unmount } = render(
      <Greeting shown={{ ...GREETING, goal: { targetBand: 6.5, examDate: null } }} />,
    );
    expect(screen.getByRole("link", { name: "Your goal: band 6.5" })).toBeVisible();
    expect(screen.queryByRole("link", { name: /Your exam/ })).not.toBeInTheDocument();
    unmount();
    render(
      <Greeting shown={{ ...GREETING, goal: { targetBand: null, examDate: "2027-03-14" } }} />,
    );
    expect(screen.getByRole("link", { name: "Your exam: 14 Mar 2027" })).toBeVisible();
    expect(screen.queryByRole("link", { name: /Your goal/ })).not.toBeInTheDocument();
  });

  it("welcomes a Student with no Results, and offers to set a goal when none is set", () => {
    render(
      <Greeting
        shown={{ ...GREETING, hasResults: false, goal: { targetBand: null, examDate: null } }}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Welcome, Sita" })).toBeVisible();
    expect(screen.getByText(/Your board is empty for now/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Set your goal" })).toHaveAttribute(
      "href",
      "/progress",
    );
  });

  it("shows a hostile name as text", () => {
    render(<Greeting shown={{ ...GREETING, name: "<img src=x onerror=alert(1)>" }} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Hello, <img");
    expect(document.querySelector("img")).toBeNull();
  });
});

describe("today's pick and the first mock (stories 36 and 40)", () => {
  it("opens the pick's start page, saying why it was chosen", () => {
    render(
      <PickCard
        pick={{ test: TEST, why: "Writing is your lowest so far." }}
        paired={false}
        index={1}
      />,
    );
    const link = screen.getByRole("link", { name: /Today's pick/ });
    expect(link).toHaveAttribute("href", "/tests/t-1");
    expect(link).toHaveTextContent("Two rivers");
    expect(link).toHaveTextContent(
      "Module Mock · 60 min · 2 tasks. Writing is your lowest so far.",
    );
    expect(link).toHaveAttribute("data-lit");
  });

  it("invites a new Student to a first Express Mock with its real length, or to the Tests", () => {
    const express = {
      ...TEST,
      kind: "express",
      module: "reading",
      minutes: 5,
      size: "5 questions",
    } as const;
    const { unmount } = render(<FirstMock test={express} />);
    expect(
      screen.getByRole("heading", { name: "5 minutes. 5 questions. See where you stand." }),
    ).toBeVisible();
    expect(screen.getByText(/short Reading test. You get your score/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Take my first Express Mock" })).toHaveAttribute(
      "href",
      "/tests/t-1",
    );
    unmount();
    render(<FirstMock test={null} />);
    expect(screen.getByRole("link", { name: "Open the Tests" })).toHaveAttribute("href", "/tests");
  });
});

describe("the Module tiles (stories 37 and 38)", () => {
  it("open the Tests page filtered to their Module, a band labelled an estimate with its change", () => {
    render(
      <ModuleTiles
        first={2}
        tiles={[
          { module: "reading", state: "band", band: 6.5, change: 0.5 },
          { module: "listening", state: "band", band: 6, change: -1 },
          { module: "writing", state: "new" },
        ]}
      />,
    );
    const reading = screen.getByRole("link", { name: "Reading: open its Tests" });
    expect(reading).toHaveAttribute("href", "/tests?module=reading");
    expect(reading).toHaveTextContent("6.5estimateUp 0.5 from last time");
    expect(screen.getByRole("link", { name: "Listening: open its Tests" })).toHaveTextContent(
      "Down 1.0 from last time",
    );
    expect(screen.getByRole("link", { name: "Writing: open its Tests" })).toHaveTextContent(
      "Not tried yetStart with an Express Mock",
    );
    expect(screen.getByText("Latest Band Score, an estimate")).toBeVisible();
    const speaking = screen.getByText("Speaking").closest("div");
    expect(speaking).not.toBeNull();
    expect(within(speaking ?? document.body).getByText("Coming soon")).toBeVisible();
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("shows a figure with the Tier a Band Score comes with, and Writing without a figure as Taken", () => {
    render(
      <ModuleTiles
        first={2}
        tiles={[
          {
            ...{ module: "reading", state: "figure", kind: "express" },
            ...{ figure: { right: 4, total: 5 }, bandWith: "Plus" },
          },
          { module: "listening", state: "band", band: 7, change: null },
          { module: "writing", state: "figure", kind: "express", figure: null, bandWith: null },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Reading: open its Tests" })).toHaveTextContent(
      "4 of 5Last Express MockBand Score with Plus",
    );
    expect(screen.getByRole("link", { name: "Listening: open its Tests" })).toHaveTextContent(
      "Your first Band Score",
    );
    expect(screen.getByRole("link", { name: "Writing: open its Tests" })).toHaveTextContent(
      "TakenLast Express Mock",
    );
  });
});

describe("what Plus and Max add (story 39)", () => {
  const ADDS: AddsView = {
    next: {
      ...{ name: "Plus", rank: 1, price: 1500, bandScore: true },
      gives: ["20 Module Mocks this month", "An estimated Band Score"],
    },
    higher: { name: "Max", gives: ["Why each answer is right"] },
    from: 1500,
  };

  it("lists what each adds from Settings, with the price and the way to the Tiers page", () => {
    render(<TierAdds adds={ADDS} index={6} />);
    const piece = screen.getByRole("region", { name: "What Plus adds" });
    expect(
      within(piece)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "20 Module Mocks this month",
      "An estimated Band Score",
      "Why each answer is right",
    ]);
    expect(piece).toHaveTextContent("And with Max:");
    expect(piece).toHaveTextContent("From Rs 1,500");
    expect(screen.getByRole("link", { name: "See the Tiers" })).toHaveAttribute("href", "/tiers");
  });

  it("says nothing of a price or a higher Tier when there is none", () => {
    render(<TierAdds adds={{ ...ADDS, higher: null, from: null }} index={6} />);
    expect(screen.queryByText(/From Rs/)).not.toBeInTheDocument();
    expect(screen.queryByText(/And with/)).not.toBeInTheDocument();
  });
});

describe("the shelf of what is coming (story 41, decision 130)", () => {
  it("is marked Coming soon with the shared label, and says plainly what will come", () => {
    render(<LaterShelf />);
    const shelf = screen.getByRole("region", { name: "Missions, streak and badges" });
    expect(within(shelf).getByText("Coming soon")).toHaveAttribute("data-tag", "later");
    expect(shelf).toHaveTextContent(
      "Daily missions, a streak and badges for practising come in a later release.",
    );
  });

  it("shows no made-up streak, missions or points that could pass for the Student's own", () => {
    render(<LaterShelf />);
    const shelf = screen.getByRole("region", { name: "Missions, streak and badges" });
    expect(shelf).not.toHaveTextContent(/days in a row|XP|Today.s Missions|Band 7/);
    expect(within(shelf).queryByRole("list")).toBeNull();
  });
});

describe("the light under the pointer (decision 137)", () => {
  it("places the light where the pointer is on a lit piece, and leaves other pieces alone", () => {
    render(
      <>
        <PointerLight />
        <a href="/x" data-lit="">
          <span>inside</span>
        </a>
        <p>plain</p>
      </>,
    );
    const lit = screen.getByRole("link");
    lit.getBoundingClientRect = () => new DOMRect(10, 20, 100, 50);
    screen
      .getByText("inside")
      .dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 40, clientY: 30 }));
    expect(lit.style.getPropertyValue("--mx")).toBe("30px");
    expect(lit.style.getPropertyValue("--my")).toBe("10px");
    const plain = screen.getByText("plain");
    placeLight({ target: plain, clientX: 1, clientY: 1 });
    placeLight({ target: null, clientX: 1, clientY: 1 });
    expect(plain.style.getPropertyValue("--mx")).toBe("");
  });
});
