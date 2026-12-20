import { describe, expect, it } from "vitest";
import { CharOccurrenceFinder } from "../src/core/char_occurrence_finder";

const finder = new CharOccurrenceFinder();

describe("CharOccurrenceFinder", () => {
  it("returns absolute offsets across segments, ascending", () => {
    const segments = [
      { from: 0, text: "foo boo" },
      { from: 20, text: "xo" },
    ];
    expect(finder.find(segments, "o")).toEqual([1, 2, 5, 6, 21]);
  });

  it("matches ASCII letters in either case, and whitespace only as itself", () => {
    // Was case-sensitive before docs/case-insensitive-char-search.md: "A" now matches "a" too.
    expect(finder.find([{ from: 0, text: "aAaA" }], "A")).toEqual([0, 1, 2, 3]);
    expect(finder.find([{ from: 0, text: "a b c" }], " ")).toEqual([1, 3]);
  });

  it("keeps non-ASCII letters exact", () => {
    expect(finder.find([{ from: 0, text: "\u00e9\u00c9" }], "\u00e9")).toEqual([0]);
  });

  it("matches a surrogate pair as one character", () => {
    const text = "a😀b😀";
    expect(finder.find([{ from: 0, text }], "😀")).toEqual([1, 4]);
  });

  it("returns nothing for an empty char, empty text, or no match", () => {
    expect(finder.find([{ from: 0, text: "abc" }], "")).toEqual([]);
    expect(finder.find([{ from: 0, text: "" }], "a")).toEqual([]);
    expect(finder.find([{ from: 0, text: "abc" }], "z")).toEqual([]);
    expect(finder.find([], "a")).toEqual([]);
  });
});
