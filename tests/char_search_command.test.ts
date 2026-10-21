import { describe, expect, it } from "vitest";
import { CharSearchCommand } from "../src/core/char_search_command";

const command = new CharSearchCommand();
const keys = (s: string) => s.match(/<[A-Za-z-]+>|./g) ?? [];

describe("CharSearchCommand", () => {
  it.each([
    "fo", "Fo", "to", "To", "2fo", "12to", "dfo", "d2fo", "2dfo", "yTx", "cto",
    '"ayfo', "gUfo", ";", ",", "3;", "d;", "y,", "ff", "f<Space>", "f<", "f(", "t.",
  ])("%s is a char search", (seq) => {
    expect(command.isCharSearch(keys(seq))).toBe(true);
  });

  it.each([
    "w", "j", "dd", "x", "ciw", "i", "f", "2f", "rf", '"fy', "gf", "zfo", "f<Esc>", "dt<Esc>", "yy", ":", "",
  ])("%s is not a char search", (seq) => {
    expect(command.isCharSearch(keys(seq))).toBe(false);
  });
});
