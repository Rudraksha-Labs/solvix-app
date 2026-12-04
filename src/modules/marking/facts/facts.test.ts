import {
  countFacts,
  countParagraphs,
  countSentences,
  linkingWords,
  repeatedWords,
  spellingMistakes,
  underLength,
  wordVariety,
} from "./index";

// Ticket 31 (story 129; spec, Writing Marking: counted by code, never by AI): what code counts in
// a Writing answer. Pure functions, each with its edges.

describe("paragraphs: blocks of text between line breaks", () => {
  it.each([
    ["", 0],
    ["   \n \n ", 0],
    ["One paragraph only.", 1],
    ["First.\n\nSecond.", 2],
    ["First.\nSecond on its own line.", 2],
    ["First.\n\n\n   \nSecond.\n\nThird.", 3],
    ["  Indented.  \n\t\nNext.", 2],
  ])("%j has %i", (text, count) => {
    expect(countParagraphs(text)).toBe(count);
  });
});

describe("sentences: runs ending at a full stop, question or exclamation mark, or the end", () => {
  it.each([
    ["", 0],
    ["...", 0],
    ["No stop at the end", 1],
    ["One. Two! Three? Four", 4],
    ["Wait... what?! Really.", 3],
    ["In 2010, 3.5 million people moved. Then fewer did.", 2],
    ["First line\n\nSecond line", 2],
    ["Mr. Shrestha agreed.", 2],
  ])("%j has %i", (text, count) => {
    expect(countSentences(text)).toBe(count);
  });
});

describe("word variety: the share of different words, in whole per cent", () => {
  it.each([
    ["", 0],
    ["one two three four", 100],
    ["the the the the", 25],
    ["The cat and THE dog", 80],
    ["a b a b a b", 33],
  ])("%j is %i %", (text, percent) => {
    expect(wordVariety(text)).toBe(percent);
  });
});

describe("repeated words: the content words used most, four times or more", () => {
  it("leaves out short common words and lists the most used first, three at most", () => {
    const text = [
      "people people people people people",
      "cities cities cities cities",
      "cars cars cars cars",
      "roads roads roads roads",
      "the the the the the the the and and and and",
      "bus bus bus",
    ].join(" ");
    expect(repeatedWords(text)).toEqual([
      { word: "people", times: 5 },
      { word: "cars", times: 4 },
      { word: "cities", times: 4 },
    ]);
  });

  it("finds none when no content word is used four times", () => {
    expect(repeatedWords("Some people like cities and some people like villages.")).toEqual([]);
  });

  it("counts a word whatever its case", () => {
    expect(repeatedWords("Water. water, WATER; Water!")).toEqual([{ word: "water", times: 4 }]);
  });
});

describe("linking words: from Solvix's own list, single words and phrases", () => {
  it.each([
    ["", { total: 0, different: 0 }],
    ["I went home and slept.", { total: 0, different: 0 }],
    ["However, it rained. However, we went.", { total: 2, different: 1 }],
    [
      "Firstly, cost. In addition, time. On the other hand, it helps. In conclusion, yes.",
      { total: 4, different: 4 },
    ],
    ["For example cars. For instance buses. Therefore, roads.", { total: 3, different: 3 }],
    ["The other hand held it.", { total: 0, different: 0 }],
    ["MOREOVER it works", { total: 1, different: 1 }],
  ])("%j", (text, found) => {
    expect(linkingWords(text)).toEqual(found);
  });
});

describe("spelling: words not in the dictionary, each once, in the order first found", () => {
  it.each([
    ["", []],
    ["The government should protect the environment.", []],
    ["The goverment should protect the enviroment and the goverment.", ["goverment", "enviroment"]],
    ["Teh cat sat.", ["teh"]],
  ])("%j", (text, mistakes) => {
    expect(spellingMistakes(text).words).toEqual(mistakes);
  });

  it("counts every misspelt word, even when repeated", () => {
    expect(spellingMistakes("recieve recieve recieve").count).toBe(3);
  });

  it.each([
    "colour",
    "favourite",
    "neighbours",
    "organise",
    "organised",
    "realising",
    "organisation",
    "analyse",
    "centre",
    "centres",
    "theatre",
    "catalogue",
    "travelled",
    "travelling",
    "licence",
    "defence",
    "programme",
  ])("accepts the British spelling %s", (word) => {
    expect(spellingMistakes(word).words).toEqual([]);
  });

  it.each(["don't", "can't", "won't", "it's", "they're", "we've", "I'll", "she'd", "I'm"])(
    "accepts the short form %s",
    (word) => {
      expect(spellingMistakes(word).words).toEqual([]);
    },
  );

  it("accepts names, numbers and capitals-only short forms", () => {
    expect(
      spellingMistakes("London had 3,500 cars in 2010 and the UK and GDP grew.").words,
    ).toEqual([]);
  });

  it("accepts a word written with a curly apostrophe", () => {
    expect(spellingMistakes("don’t it’s").words).toEqual([]);
  });

  it("splits hyphenated words and checks each part", () => {
    expect(spellingMistakes("well-known long-term rong-way").words).toEqual(["rong"]);
  });
});

describe("under length: fewer words than the task asks for", () => {
  it.each([
    [0, 150, true],
    [149, 150, true],
    [150, 150, false],
    [400, 250, false],
  ])("%i words of %i is under: %s", (words, minimum, under) => {
    expect(underLength(words, minimum)).toBe(under);
  });
});

describe("all the facts of one answer", () => {
  it("counts each fact of the answer against the task's minimum", () => {
    const answer = [
      "Many people now search the internet, so some say libraries are no longer needed.",
      "However, libraries give a quiet place to study. For example, students work there for hours.",
      "In conclusion, libraries remain worth keeping, and I disagree with the goverment.",
    ].join("\n\n");
    expect(countFacts(answer, 250)).toEqual({
      words: 41,
      minWords: 250,
      paragraphs: 3,
      sentences: 4,
      variety: 90,
      repeated: [],
      linking: { total: 3, different: 3 },
      spelling: { count: 1, words: ["goverment"] },
    });
  });

  it("keeps at most ten misspelt words to show", () => {
    const answer = Array.from({ length: 14 }, (_, index) => `zzq${"x".repeat(index)}`).join(" ");
    const facts = countFacts(answer, 50);
    expect(facts.spelling.count).toBe(14);
    expect(facts.spelling.words).toHaveLength(10);
  });
});
