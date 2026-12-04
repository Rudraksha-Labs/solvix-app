import { CONFETTI_COUNT, confettiPieces, countValue, movedPiece, type Piece } from "./reveal";

// Ticket 23 (design system 11.1, Reveal): the count-up and the confetti, without a clock.

describe("a count-up", () => {
  it("starts at nothing and ends at the value", () => {
    expect(countValue(0, 23, 1)).toBe(0);
    expect(countValue(1, 23, 1)).toBe(23);
    expect(countValue(2, 23, 1)).toBe(23);
    expect(countValue(-1, 23, 1)).toBe(0);
  });

  it("eases out, and keeps to the steps of a band", () => {
    expect(countValue(0.5, 40, 1)).toBe(35);
    expect(countValue(0.5, 6.5, 0.5) % 0.5).toBe(0);
  });
});

describe("confetti", () => {
  const fixed = () => 0.5;

  it("is bigger for a good result than a weak one", () => {
    expect(CONFETTI_COUNT.big).toBeGreaterThan(CONFETTI_COUNT.mid);
    expect(CONFETTI_COUNT.mid).toBeGreaterThan(CONFETTI_COUNT.small);
  });

  it("flies up from the score in the Module's colours, in turn", () => {
    const pieces = confettiPieces(3, { x: 100, y: 200 }, ["coral", "ink"], fixed);
    expect(pieces.map((piece) => piece.color)).toEqual(["coral", "ink", "coral"]);
    expect(pieces[0]).toMatchObject({ x: 100, y: 200 });
    expect(pieces[0]?.vy).toBeLessThan(0);
    expect(confettiPieces(1, { x: 0, y: 0 }, [], fixed)[0]?.color).toBe("");
  });

  it("falls back down as it flies", () => {
    const [piece] = confettiPieces(1, { x: 0, y: 0 }, ["coral"], () => 0.3);
    if (piece === undefined) throw new Error("no piece");
    let moved: Piece = piece;
    for (let step = 0; step < 10; step += 1) moved = movedPiece(moved, 1 / 60);
    expect(moved.vy).toBeGreaterThan(piece.vy);
    expect(moved.y).toBeLessThan(0);
    expect(moved.angle).not.toBe(piece.angle);
  });
});
