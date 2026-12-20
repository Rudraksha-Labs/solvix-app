import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import type { PaymentShown } from "@/lib/forms/payment-methods";

import type { RequestView } from "./_parts/request-view";
import { TiersPageView } from "./_parts/tiers-page";
import type { TiersShown } from "./_parts/tiers-view";
import { RequestPageView } from "./request/_parts/request-page";
import type { SendAction } from "./request/_parts/request-form";
import type { CancelAction } from "./request/_parts/waiting-card";

// Ticket 37 (stories 28 and 150 to 157; prototype: Premium and Premium Request): the Tiers page
// and the Premium Request page show what the server decided; the form sends the proof to the
// upload address and then only the choice, the proof's id and the note; a waiting request can
// be cancelled after one question, the safe choice first.

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const PROOF_ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const REQUEST_ID = "1c9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const LINES = [{ text: "The correct answers after every test", comingSoon: false }];
const card = (rank: 0 | 1 | 2, name: string, price: string) => ({
  rank,
  name,
  description: `${name} line`,
  price,
  per: rank === 0 ? "" : "a month",
  includes: LINES,
  mine: null,
  period: null,
  backNote: null,
  foot: [],
});

const ok = <T,>(data: T) => ({ ok: true, data }) as const;

beforeEach(() => {
  router.refresh.mockReset();
  vi.unstubAllGlobals();
});

describe("the Tiers page (stories 150 to 153)", () => {
  const plus: TiersShown = {
    lead: "You are on Plus: 26 days left, until 31 Dec 2026.",
    waiting: null,
    cards: [
      card(0, "Basic", "Rs 0"),
      {
        ...card(1, "Plus", "Rs 1,500"),
        mine: "tier",
        period: {
          ...{ daysLeft: 26, words: "days left", ends: "31 Dec 2026", started: "1 Dec 2026" },
          ...{ used: 4, total: 30, trial: false },
        },
      },
      {
        ...card(2, "Max", "Rs 2,500"),
        includes: [{ text: "10 Full Mocks a month", comingSoon: true }],
        foot: [
          {
            kind: "upgrade",
            label: "Upgrade to Max",
            href: "/tiers/request?kind=upgrade",
            extra: "Rs 1,000",
            sum: "Rs 2,500 − Rs 1,500 = Rs 1,000",
            keepsEnd: "Your Premium Period keeps its end date, 31 Dec 2026.",
          },
        ],
      },
    ],
  };

  it("shows the three Tiers with their prices, the own Tier marked, and no how-to-pay", () => {
    render(<TiersPageView shown={plus} />);
    expect(screen.getByRole("heading", { level: 1, name: "Tiers" })).toBeInTheDocument();
    const own = screen.getByRole("region", { name: "Plus, your Tier" });
    expect(own).toHaveTextContent("Your Tier");
    expect(own).toHaveTextContent("Rs 1,500 a month");
    expect(
      within(own).getByRole("group", {
        name: "Your Premium Period: 26 days left, ends 31 Dec 2026",
      }),
    ).toHaveTextContent("4 of 30 days used · started 1 Dec 2026");
    expect(screen.queryByText(/how to pay/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Request Plus/ })).not.toBeInTheDocument();
  });

  it("offers the upgrade on Max with its sum and the end date kept", () => {
    render(<TiersPageView shown={plus} />);
    const max = screen.getByRole("region", { name: "Max" });
    expect(max).toHaveTextContent("Extra to payRs 1,000");
    expect(max).toHaveTextContent("Rs 2,500 − Rs 1,500 = Rs 1,000");
    expect(max).toHaveTextContent("Your Premium Period keeps its end date, 31 Dec 2026.");
    expect(within(max).getByRole("link", { name: "Upgrade to Max" })).toHaveAttribute(
      "href",
      "/tiers/request?kind=upgrade",
    );
    expect(max).toHaveTextContent("Coming soon");
  });

  it("says a waiting request in one line linking to it", () => {
    render(
      <TiersPageView
        shown={{ ...plus, waiting: "Your request for Max is waiting for approval." }}
      />,
    );
    const line = screen.getByRole("status");
    expect(line).toHaveTextContent("Your request for Max is waiting for approval.");
    expect(within(line).getByRole("link", { name: "See it" })).toHaveAttribute(
      "href",
      "/tiers/request",
    );
  });

  it("marks a Trial as 'Your trial', in words", () => {
    const trial = plus.cards.map((item) =>
      item.rank === 1 ? { ...item, mine: "trial" as const } : item,
    );
    render(<TiersPageView shown={{ ...plus, cards: trial }} />);
    expect(screen.getByRole("region", { name: "Plus, your trial" })).toHaveTextContent(
      "Your trial",
    );
  });

  it.each(HOSTILE_STRINGS)("shows a Tier name from Settings as plain text: %s", (name) => {
    const { container } = render(
      <TiersPageView shown={{ ...plus, cards: [card(0, name, "Rs 0")] }} />,
    );
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(name);
    expect(container.querySelector("script, img, style")).toBeNull();
  });
});

const METHODS: readonly PaymentShown[] = [
  {
    id: "m-esewa",
    provider: "esewa",
    name: "eSewa",
    steps: "Open eSewa and tap Scan.\nScan this QR code.",
    pictureUrl: "https://store.test/esewa.png",
  },
  {
    id: "m-fonepay",
    provider: "fonepay",
    name: "NIC Asia (Fonepay)",
    steps: "Open your bank's app.",
    pictureUrl: "https://store.test/fonepay.png",
  },
];

const form: Extract<RequestView, { state: "form" }> = {
  state: "form",
  methods: METHODS,
  upgrade: null,
  choices: [
    { choice: "1", rank: 1, name: "Plus", price: "Rs 1,500 a month", kind: "new" },
    { choice: "2", rank: 2, name: "Max", price: "Rs 2,500 a month", kind: "new" },
  ],
  chosen: "2",
  instructions: "Pay to <b>Solvix</b> at the shop.",
  payLine: "Pay the price of the Tier you choose: Plus Rs 1,500 a month, Max Rs 2,500 a month.",
  rejected: null,
  earlier: [],
};

function showForm(view: RequestView, send: SendAction = vi.fn<SendAction>()) {
  render(<RequestPageView view={view} send={send} cancel={vi.fn<CancelAction>()} />);
  return send;
}

function attach(file: File): void {
  fireEvent.change(screen.getByLabelText("Proof of payment"), { target: { files: [file] } });
}

const pdf = () => new File(["%PDF-1.4"], "paid.pdf", { type: "application/pdf" });

describe("the Premium Request form (stories 155 and 156)", () => {
  it("shows how to pay as plain text, the chosen Tier, and a way back", () => {
    showForm(form);
    expect(screen.getByRole("region", { name: "How to pay" })).toHaveTextContent(
      "Pay to <b>Solvix</b> at the shop.",
    );
    expect(screen.getByRole("radio", { name: /Max/ })).toBeChecked();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Max");
    expect(screen.getByRole("link", { name: "Tiers" })).toHaveAttribute("href", "/tiers");
  });

  it("puts how to pay before the form, so a Student on a phone pays first (story 25)", () => {
    showForm(form);
    const pay = screen.getByRole("region", { name: "How to pay" });
    const send = screen.getByRole("button", { name: "Send the request" });
    expect(pay.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pay).toHaveTextContent(
      "Pay the price of the Tier you choose: Plus Rs 1,500 a month, Max Rs 2,500 a month.",
    );
  });

  it("shows no price line when the Admin left it empty (story 24)", () => {
    showForm({ ...form, payLine: "" });
    const pay = screen.getByRole("region", { name: "How to pay" });
    expect(within(pay).getAllByRole("paragraph")).toHaveLength(1);
  });

  it("follows the choice in the ticket", () => {
    showForm(form);
    fireEvent.click(screen.getByRole("radio", { name: /Plus/ }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Plus");
  });

  it("asks for the proof first and sends nothing without it", async () => {
    const send = showForm(form);
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(
      await screen.findByText("Attach the picture or PDF of your payment first."),
    ).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a file over 5 MB or of another kind before sending it", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    showForm(form);
    attach(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" }));
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(await screen.findByText(/over 5 MB/)).toBeInTheDocument();
    attach(new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }));
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(
      await screen.findByText(/Attach a picture \(PNG, JPG or WebP\) or a PDF/),
    ).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uploads the proof, then sends only the choice, the proof's id and the note", async () => {
    const fetcher = vi.fn(() => Promise.resolve(Response.json({ kept: true, proofId: PROOF_ID })));
    vi.stubGlobal("fetch", fetcher);
    const send = vi.fn<SendAction>(() => Promise.resolve(ok({ ok: true, requestId: REQUEST_ID })));
    showForm(form, send);
    attach(pdf());
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: "Paid at 10am" } });
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    await waitFor(() => {
      expect(router.refresh).toHaveBeenCalled();
    });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/uploads/proofs",
      expect.objectContaining({ method: "POST" }),
    );
    expect(send).toHaveBeenCalledWith({ choice: "2", proofId: PROOF_ID, note: "Paid at 10am" });
  });

  it("says what the server refused, in words", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ kept: true, proofId: PROOF_ID })));
    showForm(form, () => Promise.resolve(ok({ ok: false, reason: "already-waiting" })));
    attach(pdf());
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You already have a request waiting. Cancel it first to send a new one.",
    );
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("says how long to wait after too many requests, and after too many files (ticket 44)", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ kept: true, proofId: PROOF_ID })));
    showForm(form, () =>
      Promise.resolve(ok({ ok: false, reason: "slow-down", retryAfterSeconds: 1500 })),
    );
    attach(pdf());
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You have sent several requests in a short time. Try again in 25 minutes.",
    );
  });

  it("says to wait when the file is one upload too many", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(Response.json({ error: { code: "rate_limited" } }, { status: 429 })),
    );
    showForm(form, () => Promise.resolve(ok({ ok: true, requestId: "r" })));
    attach(pdf());
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(await screen.findByText(/several files in a short time/)).toBeVisible();
  });

  it("says the upload's own problem under the file", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        Response.json({ kept: false, problem: "This file could not be read." }, { status: 400 }),
      ),
    );
    const send = showForm(form);
    attach(pdf());
    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(await screen.findByText("This file could not be read.")).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it("fixes the upgrade to Max with its sum and sends the upgrade (story 156)", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ kept: true, proofId: PROOF_ID })));
    const send = vi.fn<SendAction>(() => Promise.resolve(ok({ ok: true, requestId: REQUEST_ID })));
    showForm(
      {
        ...form,
        choices: [],
        chosen: null,
        upgrade: {
          ...{ name: "Max", fromName: "Plus", price: "Rs 1,000", extra: "Rs 1,000 extra" },
          sum: "Rs 2,500 − Rs 1,500 = Rs 1,000",
          keepsEnd: "Your Premium Period keeps its end date, 31 Dec 2026.",
        },
      },
      send,
    );
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByText("Upgrade from Plus")).toBeInTheDocument();
    expect(screen.getByText("Rs 2,500 − Rs 1,500 = Rs 1,000")).toBeInTheDocument();
    attach(pdf());
    fireEvent.click(screen.getByRole("button", { name: "Send the upgrade request" }));
    await waitFor(() => {
      expect(send).toHaveBeenCalledWith({ choice: "upgrade", proofId: PROOF_ID, note: "" });
    });
  });

  it("shows why the last request was not approved", () => {
    showForm({ ...form, rejected: "The amount cannot be read." });
    expect(screen.getByText("Your last request was not approved")).toBeInTheDocument();
    expect(screen.getByText("The amount cannot be read.")).toBeInTheDocument();
  });
});

describe("a waiting request (story 157)", () => {
  const waiting: RequestView = {
    state: "waiting",
    request: {
      ...{ id: REQUEST_ID, kind: "new", rank: 2, tierName: "Max", fromName: "Basic" },
      ...{ amount: "Rs 2,500 a month", sent: "Today, 11:05", keepsEnd: null },
    },
    earlier: [
      {
        ...{ id: PROOF_ID, tierName: "Plus", rank: 1, kind: "New request", state: "rejected" },
        ...{ stateWords: "Not approved", sent: "1 Dec", amount: "Rs 1,500 a month" },
        reason: "Blurry",
      },
    ],
  };

  function showWaiting(cancel: CancelAction) {
    render(<RequestPageView view={waiting} send={vi.fn<SendAction>()} cancel={cancel} />);
  }

  it("says it waits, with the date, the Tier, the amount and the proof's own address", () => {
    showWaiting(vi.fn<CancelAction>());
    expect(screen.getByRole("heading", { name: "Waiting for approval" })).toBeInTheDocument();
    expect(screen.getByText(/Your request for Max was sent today, 11:05/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your proof" })).toHaveAttribute(
      "href",
      `/api/premium-requests/${REQUEST_ID}/proof`,
    );
    expect(screen.queryByRole("region", { name: "How to pay" })).not.toBeInTheDocument();
  });

  it("lists earlier requests with their outcome in words and the reason", () => {
    showWaiting(vi.fn<CancelAction>());
    const earlier = screen.getByRole("region", { name: "Earlier requests" });
    expect(earlier).toHaveTextContent("Plus · New request");
    expect(earlier).toHaveTextContent("Not approved");
    expect(earlier).toHaveTextContent("The reason: Blurry");
  });

  it("cancels only after the question, 'Keep it' first", async () => {
    const cancel = vi.fn<CancelAction>(() => Promise.resolve(ok({ ok: true })));
    showWaiting(cancel);
    fireEvent.click(screen.getByRole("button", { name: "Cancel this request" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel this request?" });
    const buttons = within(dialog)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(buttons.slice(-2)).toEqual(["Keep it", "Cancel request"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel this request" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel request" }));
    await waitFor(() => {
      expect(router.refresh).toHaveBeenCalled();
    });
    expect(cancel).toHaveBeenCalledWith({ requestId: REQUEST_ID });
  });

  it("says when it could not be cancelled", async () => {
    showWaiting(() => Promise.resolve(ok({ ok: false })));
    fireEvent.click(screen.getByRole("button", { name: "Cancel this request" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be cancelled");
  });
});

describe("nothing to ask for", () => {
  it("says so, with a way to the Tiers", () => {
    showForm({ state: "nothing", line: "You are on Max: 26 days left.", earlier: [] });
    expect(screen.getByRole("heading", { name: "Nothing to send now" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the Tiers" })).toHaveAttribute("href", "/tiers");
  });
});

describe("How to pay: the payment app tiles and the pop-up (Payment Methods, ticket 03)", () => {
  const tile = (name: string) =>
    screen.getByRole("button", { name: `Pay with ${name}: see its QR code` });
  const popup = () => screen.getByRole("dialog");
  const open = (name: string) => {
    tile(name).focus();
    fireEvent.click(tile(name));
    return within(popup());
  };

  it("shows the short message, a tile for each method in order, then the price line", () => {
    showForm(form);
    const pay = within(screen.getByRole("region", { name: "How to pay" }));
    const tiles = pay.getAllByRole("button");
    expect(tiles.map((each) => each.getAttribute("aria-label"))).toEqual([
      "Pay with eSewa: see its QR code",
      "Pay with NIC Asia (Fonepay): see its QR code",
    ]);
    expect(tiles[1]).toHaveTextContent("NIC Asia (Fonepay)Scan the QR code to pay");
    expect(pay.getByText("Pay to <b>Solvix</b> at the shop.")).toBeVisible();
    expect(pay.getByText(/^Pay the price of the Tier you choose/)).toBeVisible();
  });

  it("tells the Student to ask Solvix when no method is set (story 42)", () => {
    showForm({ ...form, methods: [] });
    const pay = screen.getByRole("region", { name: "How to pay" });
    expect(pay).toHaveTextContent(
      "Solvix has not added a way to pay yet. Please ask Solvix before you pay.",
    );
    expect(within(pay).queryAllByRole("button")).toHaveLength(0);
    expect(pay).toHaveTextContent("Pay to <b>Solvix</b> at the shop.");
  });

  it("opens at the method tapped, with its picture, its steps and the logo buttons", () => {
    showForm(form);
    const pop = open("NIC Asia (Fonepay)");
    expect(pop.getByRole("heading", { name: "Choose how to pay" })).toBeVisible();
    const tabs = pop.getAllByRole("tab");
    expect(tabs.map((each) => each.getAttribute("aria-label"))).toEqual([
      "eSewa",
      "NIC Asia (Fonepay)",
    ]);
    expect(pop.getByRole("tab", { name: "NIC Asia (Fonepay)" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const shown = pop.getByRole("tabpanel", { name: "NIC Asia (Fonepay)" });
    expect(within(shown).getByRole("img")).toHaveAttribute("src", "https://store.test/fonepay.png");
    expect(shown).toHaveTextContent("Open your bank's app.");
    expect(pop.queryByRole("button", { name: "Done" })).toBeNull();
  });

  it("changes method with a logo button and with the arrow keys, never past the ends", () => {
    showForm(form);
    const pop = open("eSewa");
    fireEvent.click(pop.getByRole("tab", { name: "NIC Asia (Fonepay)" }));
    expect(pop.getByRole("tab", { name: "NIC Asia (Fonepay)" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(pop.getByRole("tab", { name: "NIC Asia (Fonepay)" }), { key: "ArrowRight" });
    expect(pop.getByRole("tab", { name: "NIC Asia (Fonepay)" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(pop.getByRole("tab", { name: "eSewa" }), { key: "ArrowLeft" });
    expect(pop.getByRole("tab", { name: "eSewa" })).toHaveAttribute("aria-selected", "true");
  });

  it("closes with the cross and with Escape, and focus goes back to the tile", async () => {
    showForm(form);
    let pop = open("eSewa");
    fireEvent.click(pop.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(tile("eSewa")).toHaveFocus();
    pop = open("NIC Asia (Fonepay)");
    fireEvent.keyDown(pop.getByRole("tab", { name: "NIC Asia (Fonepay)" }), { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(tile("NIC Asia (Fonepay)")).toHaveFocus();
  });

  it("says How to pay and shows no logo buttons for one method", () => {
    const [first] = METHODS;
    showForm({ ...form, methods: first === undefined ? [] : [first] });
    const pop = open("eSewa");
    expect(pop.getByRole("heading", { name: "How to pay" })).toBeVisible();
    expect(pop.queryAllByRole("tab")).toHaveLength(0);
  });
});

describe("swiping between Payment Methods (ticket 04; stories 31 to 35)", () => {
  const THREE: readonly PaymentShown[] = [
    ...METHODS,
    { id: "m-khalti", provider: "khalti", name: "Khalti", steps: "", pictureUrl: null },
  ];
  let clock = 0;
  beforeEach(() => {
    clock = 0;
    vi.spyOn(performance, "now").mockImplementation(() => clock);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function pointer(target: Element, type: string, x: number, y = 0): void {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      pointerType: { value: "touch" },
    });
    fireEvent(target, event);
  }

  /** A swipe from x 200 by `dx` (and `dy`), taking `ms`. */
  function swipe(dx: number, ms: number, dy = 0): void {
    const track = screen.getByRole("group", { name: "Swipe to see the other ways to pay" });
    pointer(track, "pointerdown", 200, 300);
    clock += ms / 2;
    pointer(track, "pointermove", 200 + dx / 2, 300 + dy / 2);
    clock += ms / 2;
    pointer(track, "pointermove", 200 + dx, 300 + dy);
    pointer(track, "pointerup", 200 + dx, 300 + dy);
  }

  const shownName = () =>
    within(screen.getByRole("dialog"))
      .getByRole("tab", { selected: true })
      .getAttribute("aria-label");

  function openAt(name: string): void {
    showForm({ ...form, methods: THREE });
    fireEvent.click(screen.getByRole("button", { name: `Pay with ${name}: see its QR code` }));
  }

  it.each([
    ["a slow swipe of 60 px to the left moves on", -60, 900, "Khalti"],
    ["a slow swipe of 40 px moves on", -40, 900, "Khalti"],
    ["a slow swipe of 25 px stays", -25, 900, "NIC Asia (Fonepay)"],
    ["a short quick flick moves on", -20, 30, "Khalti"],
    ["a swipe to the right goes back", 60, 900, "eSewa"],
  ])("%s", (_case, dx, ms, ends) => {
    openAt("NIC Asia (Fonepay)");
    swipe(dx, ms);
    expect(shownName()).toBe(ends);
  });

  it("stops at the first and the last method; it never wraps round", () => {
    openAt("eSewa");
    swipe(80, 200);
    expect(shownName()).toBe("eSewa");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("tab", { name: "Khalti" }));
    swipe(-80, 200);
    expect(shownName()).toBe("Khalti");
  });

  it("does not change method for a movement more up or down than sideways", () => {
    openAt("NIC Asia (Fonepay)");
    swipe(-50, 300, 160);
    expect(shownName()).toBe("NIC Asia (Fonepay)");
  });
});
