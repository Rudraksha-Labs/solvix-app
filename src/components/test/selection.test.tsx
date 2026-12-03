import { stretchesIn } from "./selection";

// Ticket 20 (story 88): the words a Student selects in the passage become highlights, one stretch
// for each paragraph the selection covers, measured in that paragraph's own text.

function passage(): HTMLElement {
  const root = document.createElement("article");
  root.innerHTML = `<h2>Title</h2>
    <p><b>A</b><span data-paragraph="0" data-passage="1">Night <mark>markets</mark> open late.</span></p>
    <p><b>B</b><span data-paragraph="1" data-passage="1">Most stalls sell food.</span></p>`;
  document.body.append(root);
  return root;
}

function textOf(root: HTMLElement, paragraph: number): Text {
  const span = root.querySelector(`[data-paragraph="${String(paragraph)}"]`);
  const text = span?.lastChild;
  if (!(text instanceof Text)) throw new Error("no text");
  return text;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the selected words as highlights", () => {
  it("measures a selection inside one paragraph past an earlier highlight", () => {
    const root = passage();
    const range = document.createRange();
    const after = textOf(root, 0);
    range.setStart(after, 1);
    range.setEnd(after, 5);
    expect(stretchesIn(root, range)).toEqual([{ passage: 1, paragraph: 0, from: 14, to: 18 }]);
  });

  it("makes one stretch for each paragraph a selection runs across", () => {
    const root = passage();
    const range = document.createRange();
    range.setStart(textOf(root, 0), 1);
    range.setEnd(textOf(root, 1), 4);
    expect(stretchesIn(root, range)).toEqual([
      { passage: 1, paragraph: 0, from: 14, to: 24 },
      { passage: 1, paragraph: 1, from: 0, to: 4 },
    ]);
  });

  it("takes whole paragraphs when the selection starts in the title", () => {
    const root = passage();
    const range = document.createRange();
    const title = root.querySelector("h2")?.firstChild;
    if (title === null || title === undefined) throw new Error("no title");
    range.setStart(title, 0);
    range.setEnd(textOf(root, 1), 0);
    expect(stretchesIn(root, range)).toEqual([{ passage: 1, paragraph: 0, from: 0, to: 24 }]);
  });

  it("finds nothing for a selection outside the passage", () => {
    const root = passage();
    const elsewhere = document.createElement("p");
    elsewhere.textContent = "Questions";
    document.body.append(elsewhere);
    const range = document.createRange();
    range.selectNodeContents(elsewhere);
    expect(stretchesIn(root, range)).toEqual([]);
  });
});
