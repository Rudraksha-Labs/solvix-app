import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";

import { AiProviderSection } from "./ai-section";
import type { AiProviderShown } from "./words";

// Ticket 30 (stories 244 to 246; prototype: Admin, Settings, AI Provider): the section shows how
// Marking is kept steady, a saved key only by its last four characters, says an alias is wrong
// before sending, and tells the Admin what "Test the connection" found.

type Act = (previous: unknown, data: FormData) => Promise<unknown>;
const actions = vi.hoisted(() => ({
  saveAiProvider: vi.fn<Act>(),
  testAiConnection: vi.fn<Act>(),
}));
vi.mock("./actions", () => actions);

const SAVED: AiProviderShown = {
  provider: "google",
  model: "gemini-2.0-flash-001",
  callsPerMinute: 30,
  keyEnding: "WXYZ",
};
const SLOW = { timeout: 5000 };

function show(shown: AiProviderShown = SAVED) {
  return render(
    <ToastProvider>
      <AiProviderSection shown={shown} checklistVersion={1} />
    </ToastProvider>,
  );
}

function sent(act: typeof actions.saveAiProvider): unknown {
  const value = act.mock.lastCall?.[1].get("value");
  return JSON.parse(typeof value === "string" ? value : "null");
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Settings › AI Provider", () => {
  it("shows the saved provider, model and calls a minute, and how Marking is kept steady", () => {
    show();
    expect(screen.getByLabelText("AI Provider")).toHaveValue("google");
    expect(screen.getByLabelText("Model")).toHaveValue("gemini-2.0-flash-001");
    expect(screen.getByLabelText("Calls a minute, at most")).toHaveValue("30");
    expect(screen.getByText("Randomness").nextElementSibling).toHaveTextContent("Off");
    expect(screen.getByText("Pinned to gemini-2.0-flash-001")).toBeInTheDocument();
    expect(screen.getByText("Checklist version").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Every answer is marked twice")).toBeInTheDocument();
    expect(screen.getByText(/^Fixed by Solvix, not by Settings\./)).toBeInTheDocument();
  });

  it("shows a saved key only by its last four characters (story 246)", () => {
    const { container } = show();
    expect(screen.getByText("ends in WXYZ")).toBeInTheDocument();
    expect(screen.queryByLabelText("New API key")).toBeNull();
    expect(container.querySelector("input[type=password]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Replace the API key" }));
    expect(screen.getByLabelText("New API key")).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Keep the old key" }));
    expect(screen.getByText("ends in WXYZ")).toBeInTheDocument();
  });

  it("asks for a key when none is saved, or for a new provider", () => {
    show(null);
    expect(screen.getByLabelText("New API key")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep the old key" })).toBeNull();
    expect(screen.getByText("Not set yet")).toBeInTheDocument();
  });

  it("asks for a new key when the provider changes", () => {
    show();
    fireEvent.change(screen.getByLabelText("AI Provider"), { target: { value: "openai" } });
    expect(screen.getByLabelText("New API key")).toBeInTheDocument();
    expect(screen.getByLabelText("Model")).toHaveAttribute(
      "placeholder",
      "Such as gpt-4o-2024-08-06",
    );
  });

  it("refuses an alias in place, with the reason, and sends nothing (story 244)", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "gemini-2.5-flash" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the AI Provider" }));
    expect(await screen.findByRole("alert", {}, SLOW)).toHaveTextContent(
      "That name can point to a newer model later",
    );
    expect(screen.getByLabelText("Model")).toHaveAttribute("aria-invalid", "true");
    expect(actions.saveAiProvider).not.toHaveBeenCalled();
  });

  it("sends the draft, keeping the saved key when none is pasted", async () => {
    actions.saveAiProvider.mockResolvedValue({ ok: true, data: { ok: true, changes: 1 } });
    show();
    fireEvent.change(screen.getByLabelText("Calls a minute, at most"), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the AI Provider" }));
    await waitFor(() => {
      expect(screen.getAllByText("Saved. This is live now.").length).toBeGreaterThan(0);
    }, SLOW);
    expect(sent(actions.saveAiProvider)).toEqual({
      provider: "google",
      model: "gemini-2.0-flash-001",
      callsPerMinute: "45",
      newKey: "",
    });
  });

  it("shows the server's reason under the key", async () => {
    const problems = { newKey: "A new provider needs its own key. Paste it." };
    actions.saveAiProvider.mockResolvedValue({ ok: true, data: { ok: false, problems } });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Save the AI Provider" }));
    await waitFor(() => {
      expect(screen.getByLabelText("New API key")).toHaveAttribute("aria-invalid", "true");
    }, SLOW);
    expect(screen.getAllByText(problems.newKey).length).toBeGreaterThan(0);
  });
});

describe("Test the connection (story 245)", () => {
  it("says it is testing, then what the provider answered", async () => {
    actions.testAiConnection.mockResolvedValue({
      ok: true,
      data: {
        ok: true,
        words: "Connected. gemini-2.0-flash-001 answered in 1.2 s.",
        problem: null,
      },
    });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Test the connection" }));
    expect(
      await screen.findByText("Connected. gemini-2.0-flash-001 answered in 1.2 s.", {}, SLOW),
    ).toBeInTheDocument();
    expect(sent(actions.testAiConnection)).toMatchObject({ provider: "google", newKey: "" });
  });

  it("says the provider's error, and forgets it when the provider changes", async () => {
    const words = "The provider refused the key. Check it, or replace it.";
    actions.testAiConnection.mockResolvedValue({
      ok: true,
      data: { ok: false, words, problem: "key" },
    });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Test the connection" }));
    expect(await screen.findByText(words, {}, SLOW)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("AI Provider"), { target: { value: "anthropic" } });
    expect(screen.queryByText(words)).toBeNull();
  });

  it("gives a short failure when the test itself is refused", async () => {
    actions.testAiConnection.mockResolvedValue({
      ok: false,
      error: { code: "invalid_input", message: "x" },
    });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Test the connection" }));
    expect(
      await screen.findByText("Could not test the connection. Check the fields above.", {}, SLOW),
    ).toBeInTheDocument();
  });
});
