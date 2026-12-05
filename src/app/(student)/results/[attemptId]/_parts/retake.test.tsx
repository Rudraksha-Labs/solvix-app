import { render, screen } from "@testing-library/react";

import type { ResultHistory } from "@/modules/results";

import { RetakeComparison, RetakeOffer } from "./retake";

// Ticket 35 (story 140; decision 123; prototype: a Result of a retake): the comparison with last
// time leads the Result, in words with a mark, never colour alone (DS-4); "Take this Test again"
// with the line that earlier Results are kept, linking to the Test's start page.

const NOW = new Date("2026-12-10T06:00:00Z");
const TEST_ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

const compared = (trend: "better" | "same" | "lower"): ResultHistory => ({
  ...{ testId: TEST_ID, times: 2, number: 2 },
  comparison: {
    ...{ state: "compared", trend, beforeAt: new Date("2026-12-03T05:00:00Z") },
    before: { kind: "score", right: 3, total: 5 },
    now: { kind: "score", right: 5, total: 5 },
  },
});

describe("RetakeComparison", () => {
  it("says You improved with the earlier score and date and the new score", () => {
    render(<RetakeComparison history={compared("better")} now={NOW} />);
    const region = screen.getByRole("region", { name: "Compared with last time" });
    expect(region).toHaveTextContent(
      "You improved: 3 of 5 last time (3 Dec), 5 of 5 now. You have taken this Test 2 times.",
    );
    expect(region).toHaveAttribute("data-trend", "better");
  });

  it.each([
    ["same" as const, "The same as last time"],
    ["lower" as const, "Lower than last time"],
  ])("says %s in words", (trend, lead) => {
    render(<RetakeComparison history={compared(trend)} now={NOW} />);
    expect(screen.getByRole("region", { name: "Compared with last time" })).toHaveTextContent(lead);
  });

  it("shows nothing on a first attempt", () => {
    const { container } = render(
      <RetakeComparison
        history={{ testId: TEST_ID, times: 1, number: 1, comparison: null }}
        now={NOW}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("RetakeOffer", () => {
  it("links to the Test's start page and says earlier Results are kept", () => {
    render(<RetakeOffer testId={TEST_ID} />);
    expect(screen.getByRole("link", { name: /Take this Test again/ })).toHaveAttribute(
      "href",
      `/tests/${TEST_ID}`,
    );
    expect(screen.getByText(/Your earlier Results are kept/)).toBeInTheDocument();
  });
});
