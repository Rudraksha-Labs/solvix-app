import { act, fireEvent, render, screen } from "@testing-library/react";

import { ShowAllDialog, type ShowAllProps } from "./show-all-dialog";

// Decision 186: the "Show all" pop-up. Its list comes from the server; it holds the search, the
// pages and closing, all through the page's address.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const PROPS: Omit<ShowAllProps, "children"> = {
  title: "Reading Express Mocks",
  closeHref: "/tests?module=reading",
  searchHref: "/tests?module=reading&show=reading-express",
  query: "",
  page: 2,
  pages: 3,
  total: 30,
  previousHref: "/tests?module=reading&show=reading-express",
  nextHref: "/tests?module=reading&show=reading-express&page=3",
  empty: "No Tests match",
  returnFocusId: "show-reading-express",
};

function draw(change: Partial<Omit<ShowAllProps, "children">> = {}): void {
  render(
    <ShowAllDialog {...PROPS} {...change}>
      <ul>
        <li>A Test</li>
      </ul>
    </ShowAllDialog>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  router.push.mockClear();
  router.replace.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the Show all pop-up (decision 186)", () => {
  it("is a dialog titled with the Module and Test Kind, holding the list", () => {
    draw();
    const dialog = screen.getByRole("dialog", { name: "Reading Express Mocks" });
    expect(dialog).toHaveTextContent("A Test");
  });

  it("shows the page, with Previous and Next as links", () => {
    draw();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      PROPS.previousHref,
    );
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", PROPS.nextHref);
  });

  it("has no page controls when everything fits on one page", () => {
    draw({ page: 1, pages: 1, total: 5, previousHref: null, nextHref: null });
    expect(screen.queryByText(/Page 1 of 1/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Next" })).toBeNull();
  });

  it("searches by title after a short pause, replacing the address, from page one", () => {
    draw();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by title" }), {
      target: { value: "night trains" },
    });
    expect(router.replace).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(router.replace).toHaveBeenCalledWith(`${PROPS.searchHref}&q=night+trains`, {
      scroll: false,
    });
  });

  it("says when nothing matches, with a way to clear the search", () => {
    draw({ query: "zzz", total: 0, page: 1, pages: 1, previousHref: null, nextHref: null });
    expect(screen.getByText("No Tests match")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear the search" }));
    expect(router.replace).toHaveBeenCalledWith(PROPS.searchHref, { scroll: false });
  });

  it("closes with Escape by going back to the page's own address", () => {
    draw();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(router.push).toHaveBeenCalledWith(PROPS.closeHref, { scroll: false });
  });

  it("closes with its close button", () => {
    draw();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(router.push).toHaveBeenCalledWith(PROPS.closeHref, { scroll: false });
  });

  it("keeps a typed search as text", () => {
    draw();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by title" }), {
      target: { value: "<script>&x=1" },
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(router.replace).toHaveBeenCalledWith(`${PROPS.searchHref}&q=%3Cscript%3E%26x%3D1`, {
      scroll: false,
    });
  });
});
