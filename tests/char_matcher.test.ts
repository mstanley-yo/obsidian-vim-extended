import { describe, expect, it } from "vitest";
import { CharMatcher } from "../src/core/char_matcher";

const matcher = new CharMatcher();
const matches = (searched: string, candidate: string) => matcher.forChar(searched)(candidate);

describe("CharMatcher", () => {
  it("matches ASCII letters in either case", () => {
    expect(matches("k", "k")).toBe(true);
    expect(matches("k", "K")).toBe(true);
    expect(matches("K", "k")).toBe(true);
    expect(matches("K", "K")).toBe(true);
    expect(matches("k", "j")).toBe(false);
  });

  it("matches digits, punctuation and space only as themselves", () => {
    expect(matches("1", "1")).toBe(true);
    expect(matches(" ", " ")).toBe(true);
    expect(matches(".", ",")).toBe(false);
  });

  it("keeps non-ASCII letters exact", () => {
    expect(matches("é", "É")).toBe(false);
    expect(matches("ß", "ẞ")).toBe(false);
    expect(matches("ß", "SS")).toBe(false);
  });

  it("matches a surrogate pair only as itself", () => {
    expect(matches("\u{1F600}", "\u{1F600}")).toBe(true);
    expect(matches("\u{1F600}", "\u{1F601}")).toBe(false);
  });
});
