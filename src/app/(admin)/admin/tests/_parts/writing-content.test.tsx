import { render, screen, within } from "@testing-library/react";

import { testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import { TestContent } from "./test-content";

// Ticket 28 (story 221; prototype: Admin, a Writing Test's page): each task with its text, the
// Criteria that apply, its picture by a short-lived address, the minimum, and the Model Answer
// with its word count and the note that Students see it only after the test.

const SIGNED = "https://store.test/read/files/5d0c3b8a?type=image%2Fwebp&until=1";

function writing(change: (test: TestFile) => TestFile = (test) => test): TestFile {
  const bytes = formatFolders("examples").find(
    (item) => item.name === "writing-module-academic-writing-1",
  )?.files["test.json"];
  const test = testFileSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
  return change(test);
}

/** Every task's text and Model Answer replaced by markup-shaped text. */
function withHostileText(test: TestFile): TestFile {
  if (test.module !== "writing") return test;
  const tasks = test.writing.tasks.map((task) => ({
    ...task,
    text: "<img src=x onerror=alert(1)> Describe.",
    modelAnswer: "<script>alert(1)</script>\n\n'; DROP TABLE tests; --",
  }));
  return { ...test, writing: { tasks } };
}

function tasksOf(content: HTMLElement): HTMLElement[] {
  return within(content)
    .getAllByRole("region")
    .filter((item) => item.dataset["task"] !== undefined);
}

describe("a Writing Test's content (ticket 28)", () => {
  it("shows each task with its Criteria, picture, minimum and Model Answer", () => {
    render(
      <TestContent
        test={writing()}
        pictures={[{ name: "internet-access-chart.png", url: SIGNED }]}
      />,
    );
    const content = screen.getByRole("region", { name: "Content" });
    expect(content).toHaveTextContent(
      "With the Model Answers. Students see them only after the test.",
    );
    const [first, second] = tasksOf(content);
    if (first === undefined || second === undefined) throw new Error("two tasks");
    expect(within(first).getByRole("heading", { name: "Task 1" })).toBeVisible();
    expect(first).toHaveTextContent("Task 1 Criteria");
    expect(first).toHaveTextContent("Marked on: Task Achievement, Coherence and Cohesion");
    expect(first).toHaveTextContent("Students write at least 150 words.");
    const picture = within(first).getByRole("img", {
      name: "The picture for Task 1: internet-access-chart.png",
    });
    expect(picture).toHaveAttribute("src", SIGNED);
    expect(first).toHaveTextContent("Preview: what Students see beside the task.");
    expect(within(first).getByText("Model Answer")).toBeVisible();
    expect(first).toHaveTextContent("The Model Answer is shown to Students only after the test.");
    expect(second).toHaveTextContent("Task 2 Criteria");
    expect(second).toHaveTextContent("Marked on: Task Response,");
    expect(within(second).queryByRole("img")).toBeNull();
  });

  it("warns, with a word, when a Model Answer is shorter than the minimum", () => {
    render(<TestContent test={writing()} pictures={[]} />);
    const [first] = tasksOf(screen.getByRole("region", { name: "Content" }));
    expect(first).toHaveTextContent(
      /\d+ words: shorter than the 150 words Students are asked for\./,
    );
    expect(first?.querySelector("[data-short='true']")).not.toBeNull();
  });

  it("says a picture is not added yet instead of showing one", () => {
    render(<TestContent test={writing()} pictures={[]} />);
    const [first] = tasksOf(screen.getByRole("region", { name: "Content" }));
    if (first === undefined) throw new Error("a task");
    expect(within(first).queryByRole("img")).toBeNull();
    expect(first).toHaveTextContent(
      "internet-access-chart.png is not added yet: add it under Pictures and recordings.",
    );
  });

  it("shows every text exactly as typed, never as markup", () => {
    const hostile = writing(withHostileText);
    render(<TestContent test={hostile} pictures={[]} />);
    const content = screen.getByRole("region", { name: "Content" });
    expect(content).toHaveTextContent("<img src=x onerror=alert(1)> Describe.");
    expect(content).toHaveTextContent("<script>alert(1)</script>");
    expect(content.querySelector("script")).toBeNull();
    expect(content.querySelectorAll("img")).toHaveLength(0);
  });
});
