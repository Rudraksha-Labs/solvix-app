import { fireEvent, render, screen } from "@testing-library/react";

import { TimesOnly } from "./times-only";

// Spec story 29 (decision 204): an imported Listening Draft the form cannot hold still has each
// part's times changed, all sent together; a refusal lists why.

const forms = vi.hoisted(() => ({ changeTimesAction: vi.fn() }));
vi.mock("../form-actions", () => forms);

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const FIRST = [
  { from: "0:00", to: "6:30" },
  { from: "6:30", to: "13:00" },
];

beforeEach(() => {
  forms.changeTimesAction.mockReset();
});

function sent(): unknown {
  const data: unknown = forms.changeTimesAction.mock.calls.at(-1)?.[1];
  if (!(data instanceof FormData)) throw new Error("Nothing was sent.");
  const times = data.get("times");
  return [data.get("testId"), typeof times === "string" ? JSON.parse(times) : null];
}

describe("each part's times without the form", () => {
  it("shows each part's times, sends them all, and says when they are saved", async () => {
    forms.changeTimesAction.mockResolvedValue({ ok: true, data: { ok: true, version: 2 } });
    render(<TimesOnly testId={ID} first={FIRST} />);
    expect(screen.getByLabelText("Part 1 starts at")).toHaveValue("0:00");
    fireEvent.change(screen.getByLabelText("Part 2 ends at"), { target: { value: "13:20" } });
    fireEvent.click(screen.getByRole("button", { name: "Save the times" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.");
    expect(sent()).toEqual([ID, [FIRST[0], { from: "6:30", to: "13:20" }]]);
  });

  it("lists why when the times are refused", async () => {
    const why = 'Part 2: "to" must come after "from"';
    forms.changeTimesAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "refused", problems: [why] },
    });
    render(<TimesOnly testId={ID} first={FIRST} />);
    fireEvent.click(screen.getByRole("button", { name: "Save the times" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(why);
  });
});
