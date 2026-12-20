import { EditorState, type Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { SurroundRegion } from "../src/features/visual_surround/surround_region";

const docOf = (text: string): Text => EditorState.create({ doc: text }).doc;
const region = new SurroundRegion();

describe("SurroundRegion", () => {
  it("charwise: the selection as selected", () => {
    expect(region.of(docOf("one two"), [{ from: 4, to: 7 }], false)).toEqual({ from: 4, to: 7 });
  });

  it("charwise over two lines ends at the selected end", () => {
    expect(region.of(docOf("one\ntwo\nthree"), [{ from: 1, to: 6 }], false)).toEqual({ from: 1, to: 6 });
  });

  it("charwise ending at the start of the next line stops at the end of the last selected line", () => {
    // to = 4 is the start of "two": the region ends at the end of "one" (offset 3).
    expect(region.of(docOf("one\ntwo"), [{ from: 0, to: 4 }], false)).toEqual({ from: 0, to: 3 });
  });

  it("linewise: from the first line's start to the last line's end", () => {
    expect(region.of(docOf("one\ntwo\nthree"), [{ from: 2, to: 6 }], true)).toEqual({ from: 0, to: 7 });
  });

  it("linewise on one line covers the whole line", () => {
    expect(region.of(docOf("one\ntwo"), [{ from: 1, to: 1 }], true)).toEqual({ from: 0, to: 3 });
  });
});
