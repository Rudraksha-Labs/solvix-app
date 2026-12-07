import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import { testFileSchema } from "@/lib/test-format";
import { formatFolders } from "@tests/support/format-checker";

import { actionTest, type ActionTest } from "./action-test";
import { TestActions } from "./test-actions";
import { TestContent } from "./test-content";
import { actionWords, deleteLine, problemsHead, problemsLine, takenWords } from "./words";

// Ticket 18 (stories 226 to 231; prototype: Admin, Question Bank, the row's More menu, and a
// Test's page): Publish or Hide, Copy, Download and Delete, asking first where a change is hard
// to undo; Delete off once taken, saying why; the content shown with its answers, as typed.

const actions = vi.hoisted(() => ({
  publishTestAction: vi.fn(),
  hideTestAction: vi.fn(),
  copyTestAction: vi.fn(),
  deleteTestAction: vi.fn(),
}));
vi.mock("../actions", () => actions);
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const DRAFT: ActionTest = {
  id: ID,
  title: "Rooftop gardens",
  state: "draft",
  timesTaken: 0,
  problems: [],
};

function show(test: ActionTest, where: "page" | "row" = "page"): void {
  render(
    <ToastProvider>
      <TestActions test={test} where={where} />
    </ToastProvider>,
  );
}

beforeEach(() => {
  Object.values(actions).forEach((action) => action.mockReset());
  router.push.mockReset();
  router.refresh.mockReset();
});

describe("a Test's page: its actions", () => {
  it("asks before publishing; Not now sends nothing, Publish sends the Test's id", async () => {
    actions.publishTestAction.mockResolvedValue({ ok: true, data: { ok: true, announced: true } });
    show(DRAFT);
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = screen.getByRole("dialog", { name: "Publish “Rooftop gardens”?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Not now" }));
    expect(actions.publishTestAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Publish" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Published. Students can take “Rooftop gardens” now.",
      );
    });
    const data: unknown = actions.publishTestAction.mock.calls[0]?.[1];
    expect(data instanceof FormData ? data.get("testId") : null).toBe(ID);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("shows what to fix instead of asking to publish an incomplete Test", () => {
    show({ ...DRAFT, problems: ["these files are missing: library.mp3"] });
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = screen.getByRole("dialog", {
      name: "“Rooftop gardens” cannot be published yet",
    });
    expect(dialog).toHaveTextContent("1 thing to fix first:");
    expect(dialog).toHaveTextContent("these files are missing: library.mp3");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(actions.publishTestAction).not.toHaveBeenCalled();
  });

  it("hides a published Test after asking, and says a refusal in a toast", async () => {
    actions.hideTestAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "not_published" },
    });
    show({ ...DRAFT, state: "published" });
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    const dialog = screen.getByRole("dialog", { name: "Hide “Rooftop gardens” from Students?" });
    expect(dialog).toHaveTextContent("Attempts already made and their Results are kept.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Hide the Test" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Only a published Test can be hidden.");
    });
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("copies at once and opens the copy", async () => {
    const copyId = "1c9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
    actions.copyTestAction.mockResolvedValue({ ok: true, data: { ok: true, testId: copyId } });
    show(DRAFT);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith(`/admin/tests/${copyId}`);
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "“Copy of Rooftop gardens” was added as a Draft.",
    );
  });

  it("offers the download as a link to the Admin-only address", () => {
    show(DRAFT);
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
      "href",
      `/api/admin/tests/${ID}/download`,
    );
  });

  it("deletes after asking and goes back to the list; Delete is off once taken, saying why", async () => {
    actions.deleteTestAction.mockResolvedValue({ ok: true, data: { ok: true } });
    show(DRAFT);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete “Rooftop gardens”?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete the Test" }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/admin/tests");
    });
  });

  it("keeps Delete off for a Test that was taken, with the reason read with it", () => {
    show({ ...DRAFT, timesTaken: 3 });
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(
      "Taken 3 times, so it cannot be deleted. Hide it instead.",
    );
  });
});

describe("a row's More menu (prototype: bankMore)", () => {
  it("opens a sheet with Open, Publish, Copy, Download and Delete", () => {
    show(DRAFT, "row");
    fireEvent.click(screen.getByRole("button", { name: "More actions for Rooftop gardens" }));
    const sheet = screen.getByRole("dialog", { name: "Rooftop gardens" });
    expect(within(sheet).getByRole("link", { name: /Open/ })).toHaveAttribute(
      "href",
      `/admin/tests/${ID}`,
    );
    expect(within(sheet).getByRole("link", { name: /Download/ })).toHaveAttribute(
      "href",
      `/api/admin/tests/${ID}/download`,
    );
    expect(within(sheet).getByRole("button", { name: /Delete/ })).toHaveTextContent(
      "Remove it for good. It has never been taken.",
    );
    fireEvent.click(within(sheet).getByRole("button", { name: /Publish/ }));
    expect(screen.getByRole("dialog", { name: "Publish “Rooftop gardens”?" })).toBeVisible();
  });

  it("copies from the list and stays on it", async () => {
    actions.copyTestAction.mockResolvedValue({ ok: true, data: { ok: true, testId: ID } });
    show({ ...DRAFT, state: "published", timesTaken: 1 }, "row");
    fireEvent.click(screen.getByRole("button", { name: "More actions for Rooftop gardens" }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByRole("button", { name: /Delete/ })).toBeDisabled();
    expect(within(sheet).getByRole("button", { name: /^Hide/ })).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: /Copy/ }));
    await waitFor(() => {
      expect(router.refresh).toHaveBeenCalled();
    });
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("the words", () => {
  it("says how often a Test was taken, and what a published Test with problems means", () => {
    expect([takenWords(0), takenWords(1), takenWords(4)]).toEqual([
      "Not taken yet",
      "Taken once",
      "Taken 4 times",
    ]);
    expect(deleteLine(1)).toBe("Taken once, so it cannot be deleted. Hide it instead.");
    expect(problemsHead("published")).toBe("This published Test now has things missing");
    expect(problemsLine("published")).toBe(
      "Students keep the last complete version until these are fixed.",
    );
    expect(problemsLine("draft")).toBe("It stays a Draft, and Students cannot see it.");
    expect(problemsLine("hidden")).toBe("It stays Hidden, and Students cannot see it.");
  });

  it("says each refusal plainly", () => {
    const refused = (reason: string, extra = {}) =>
      actionWords("publish", "T", { ok: false, reason, ...extra }).text;
    expect(refused("incomplete", { problems: ["a", "b"] })).toBe("Not published: 2 things to fix.");
    expect(refused("taken", { timesTaken: 2 })).toBe(
      "Taken 2 times, so it cannot be deleted. Hide it instead.",
    );
    expect(refused("already_published")).toBe("It is already published.");
    expect(refused("not_found")).toBe("This Test is no longer in the Question Bank.");
    expect(actionWords("hide", "T", { problem: "not-found" })).toEqual({
      text: "This Test is no longer in the Question Bank.",
      failed: true,
    });
    expect(actionWords("delete", "T", { ok: true }).text).toBe("“T” was deleted.");
  });

  it("passes only what the actions need", () => {
    const withMore = { ...DRAFT, content: "answers" };
    expect(actionTest(withMore)).toEqual(DRAFT);
  });
});

describe("a Test's content (ticket 18)", () => {
  it("shows the questions with their accepted answers and explanations, text as typed", () => {
    const folder = formatFolders("examples").find(
      (item) => item.name === "reading-express-rooftop-gardens",
    );
    const raw: unknown = JSON.parse(new TextDecoder().decode(folder?.files["test.json"]));
    const test = testFileSchema.parse(raw);
    if (test.module !== "reading") throw new Error("not reading");
    const hostile = { ...test, title: "<b>x</b>" };
    render(<TestContent test={hostile} />);
    const content = screen.getByRole("region", { name: "Content" });
    expect(content).toHaveTextContent("Passage 1:");
    expect(within(content).getAllByText("Accepted answers").length).toBeGreaterThan(0);
    expect(within(content).getAllByText("Why this is right").length).toBeGreaterThan(0);
    expect(content.querySelector("b > b")).toBeNull();
  });

  it("marks each accepted answer apart from the words around it (owner, 6 December 2026)", () => {
    const folder = formatFolders("examples").find(
      (item) => item.name === "reading-express-rooftop-gardens",
    );
    const raw: unknown = JSON.parse(new TextDecoder().decode(folder?.files["test.json"]));
    render(<TestContent test={testFileSchema.parse(raw)} />);
    const [first] = screen.getAllByRole("list", { name: "Accepted answers" });
    const answers = within(first ?? document.body).getAllByRole("listitem");
    expect(answers.map((answer) => answer.textContent)).toEqual(["TRUE"]);
    expect(answers[0]?.querySelector("svg")).not.toBeNull();
  });
});
