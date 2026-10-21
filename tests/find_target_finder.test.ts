import { describe, expect, it } from "vitest";
import { FindTargetFinder } from "../src/features/find_highlight/find_target_finder";

const finder = new FindTargetFinder();
const offsets = (text: string, cursor: number, char: string) => finder.find(text, cursor, char).map((r) => r.from);

describe("FindTargetFinder", () => {
  it("marks every occurrence in both directions", () => {
    // "foo boo": cursor on the first o (1)
    expect(offsets("foo boo", 1, "o")).toEqual([2, 5, 6]);
    expect(offsets("foo boo", 0, "o")).toEqual([1, 2, 5, 6]);
  });

  it("does not mark the cell under the cursor", () => {
    expect(offsets("a.b.c", 1, ".")).toEqual([3]);
  });

  it("returns nothing when only the cursor cell matches or nothing matches", () => {
    expect(offsets("abc", 1, "b")).toEqual([]);
    expect(offsets("abc", 0, "z")).toEqual([]);
    expect(offsets("", 0, "a")).toEqual([]);
    expect(offsets("abc", 0, "")).toEqual([]);
  });

  it("is case sensitive", () => {
    expect(offsets("aAaA", 0, "A")).toEqual([1, 3]);
  });

  it("marks spaces when space was searched", () => {
    expect(offsets("a b c", 0, " ")).toEqual([1, 3]);
  });

  it("marks astral characters as whole code points", () => {
    expect(finder.find("a😀b😀", 1, "😀")).toEqual([{ from: 4, to: 6 }]);
  });
});
