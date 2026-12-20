import { describe, expect, it } from "vitest";
import { ChordBuffer } from "../src/features/vim_mode_status/chord_buffer";

describe("ChordBuffer", () => {
  it("shows typed keys as ' g o-' and clears on Esc or clear()", () => {
    const chord = new ChordBuffer(() => false);
    expect(chord.text()).toBe("");
    chord.press("g");
    chord.press("o");
    expect(chord.text()).toBe(" g o-");
    chord.press("<Esc>");
    expect(chord.text()).toBe("");
    chord.press("d");
    chord.clear();
    expect(chord.text()).toBe("");
  });

  it("clears when the typed keys complete a vimrc mapping", () => {
    const chord = new ChordBuffer((text) => text === "go");
    chord.press("g");
    expect(chord.text()).toBe(" g-");
    chord.press("o");
    expect(chord.text()).toBe("");
  });
});
