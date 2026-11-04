import { describe, expect, it } from "vitest";
import { CharSearchTarget } from "../src/core/char_search_target";

const target = new CharSearchTarget();
const pick = (offsets: number[], cursor: number, forward: boolean, count = 1, till = false) =>
  target.select(offsets, cursor, { forward, till, count });

describe("CharSearchTarget", () => {
  it("goes to the nearest match in the direction of the search", () => {
    expect(pick([2, 8, 15], 5, true)).toBe(8);
    expect(pick([2, 8, 15], 5, false)).toBe(2);
  });

  it("never selects the cursor cell or anything on the wrong side", () => {
    expect(pick([5], 5, true)).toBeNull();
    expect(pick([5], 5, false)).toBeNull();
    expect(pick([1, 3], 3, true)).toBeNull();
  });

  it("counts matches in the search direction", () => {
    expect(pick([2, 8, 15], 0, true, 2)).toBe(8);
    expect(pick([2, 8, 15], 20, false, 3)).toBe(2);
    expect(pick([2, 8, 15], 0, true, 4)).toBeNull();
  });

  it("stops one character before a forward match and one after a backward match for till", () => {
    expect(pick([10], 0, true, 1, true)).toBe(9);
    expect(pick([3], 9, false, 1, true)).toBe(4);
  });

  it("skips a till target that would not move the cursor", () => {
    // Match right after the cursor: "t" would stay put, so the next match is used.
    expect(pick([4, 9], 3, true, 1, true)).toBe(8);
    // Backward till: match at 2 would target 3 (= cursor), so it is skipped; match at 0 targets 1.
    expect(pick([0, 2], 3, false, 1, true)).toBe(1);
  });

  it("returns null when there are no matches", () => {
    expect(pick([], 0, true)).toBeNull();
  });
});
