import { testFileSchema, type TestFile } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import { writingTasks } from "./writing-tasks";

// Ticket 28 (story 221): a Writing Test's tasks as its page shows them to an Admin: the task's
// text, which Criteria apply, its picture, the minimum, and the Model Answer with its word count.

const FOLDERS = formatFolders("examples");

function testOf(name: string): TestFile {
  const bytes = FOLDERS.find((item) => item.name === name)?.files["test.json"];
  if (bytes === undefined) throw new Error(`no ${name}`);
  return testFileSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
}

function writingOf(name: string, change: (text: string) => string = (text) => text): TestFile {
  const test = testOf(name);
  if (test.module !== "writing") throw new Error("not writing");
  const tasks = test.writing.tasks.map((task) => ({
    ...task,
    modelAnswer: change(task.modelAnswer),
  }));
  return { ...test, writing: { tasks } };
}

describe("a Writing Test's tasks on its page (story 221)", () => {
  const LONG = () => `${"word ".repeat(75)}\n\n${"word ".repeat(75)}`;

  it("shows Task 1 with its Criteria, picture, minimum and Model Answer", () => {
    const [first] = writingTasks(writingOf("writing-module-academic-writing-1", LONG));
    expect(first).toEqual({
      heading: "Task 1",
      paragraphs: [expect.stringMatching(/^The chart shows/)],
      criteria: "Task 1 Criteria",
      criteriaLine:
        "Marked on: Task Achievement, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy.",
      image: "internet-access-chart.png",
      minimum: "Students write at least 150 words.",
      modelAnswer: [expect.any(String), expect.any(String)],
      modelWords: "150 words. Students are asked for at least 150.",
      short: false,
    });
  });

  it("shows Task 2 with its own Criteria and no picture", () => {
    const [, second] = writingTasks(writingOf("writing-module-academic-writing-1", LONG));
    expect(second?.heading).toBe("Task 2");
    expect(second?.criteria).toBe("Task 2 Criteria");
    expect(second?.criteriaLine).toContain("Marked on: Task Response,");
    expect(second?.image).toBeNull();
  });

  it("calls an Express Test's one task simply the task", () => {
    const tasks = writingTasks(writingOf("writing-express-two-rivers"));
    expect(tasks.map((task) => task.heading)).toEqual(["The task"]);
  });

  it("says when a Model Answer is shorter than the words Students are asked for", () => {
    const [first] = writingTasks(
      writingOf("writing-module-academic-writing-1", () => "Too short.\n\nStill short."),
    );
    expect(first?.modelWords).toBe("4 words: shorter than the 150 words Students are asked for.");
    expect(first?.short).toBe(true);
    expect(first?.modelAnswer).toEqual(["Too short.", "Still short."]);
  });

  it("counts one word as a word", () => {
    const [first] = writingTasks(writingOf("writing-express-two-rivers", () => "Rivers"));
    expect(first?.modelWords).toMatch(/^1 word: shorter than/);
  });

  it("has no tasks for a Test of another Module", () => {
    expect(writingTasks(testOf("reading-express-rooftop-gardens"))).toEqual([]);
  });
});
