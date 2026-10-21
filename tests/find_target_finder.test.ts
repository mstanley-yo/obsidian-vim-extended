import { describe, expect, it } from "vitest";
import { FindTargetFinder } from "../src/features/find_highlight/find_target_finder";

const finder = new FindTargetFinder();
const offsets = (text: string, cursor: number, motion: "f" | "F" | "t" | "T") =>
  finder.find(text, cursor, motion).map((r) => r.from);

describe("FindTargetFinder", () => {
  it("f marks the first occurrence of each distinct char right of the cursor", () => {
    // "hello world", cursor on h: e l(2) o(4) w(6) r(8) d(10); repeated l and o are not marked again
    expect(offsets("hello world", 0, "f")).toEqual([1, 2, 4, 6, 8, 10]);
  });

  it("does not mark the char under the cursor or anything on its left for f", () => {
    expect(offsets("abcabc", 1, "f")).toEqual([2, 3, 4]);
  });

  it("F marks the first occurrence of each char walking left", () => {
    // cursor on last char of "abcab" (index 4): left side "abca" -> nearest a(3), c(2), b(1)
    expect(offsets("abcab", 4, "F")).toEqual([1, 2, 3]);
  });

  it("t and T mark the same characters as f and F", () => {
    expect(offsets("hello world", 3, "t")).toEqual(offsets("hello world", 3, "f"));
    expect(offsets("hello world", 8, "T")).toEqual(offsets("hello world", 8, "F"));
  });

  it("skips whitespace", () => {
    expect(offsets("a  b\tc", 0, "f")).toEqual([3, 5]);
  });

  it("is case sensitive", () => {
    expect(offsets("xaA", 0, "f")).toEqual([1, 2]);
  });

  it("returns nothing at the line ends and on empty lines", () => {
    expect(offsets("abc", 2, "f")).toEqual([]);
    expect(offsets("abc", 0, "F")).toEqual([]);
    expect(offsets("", 0, "f")).toEqual([]);
  });

  it("keeps surrogate pairs whole in both directions", () => {
    const text = "a😀b😀"; // 😀 occupies offsets 1-2 and 4-5
    expect(finder.find(text, 0, "f")).toEqual([
      { from: 1, to: 3 },
      { from: 3, to: 4 },
    ]);
    expect(finder.find(text, 4, "F")).toEqual([
      { from: 0, to: 1 },
      { from: 1, to: 3 },
      { from: 3, to: 4 },
    ]);
  });
});
