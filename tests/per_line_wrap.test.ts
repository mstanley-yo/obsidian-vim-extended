import { EditorState, type Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { PerLineWrap } from "../src/features/visual_surround/per_line_wrap";

const docOf = (text: string): Text => EditorState.create({ doc: text }).doc;
const perLine = new PerLineWrap();

function applied(text: string, edit: ReturnType<PerLineWrap["plan"]>) {
  const state = EditorState.create({ doc: text }).update({ changes: edit.changes, selection: { anchor: edit.caret } }).state;
  return { text: state.doc.toString(), caret: state.selection.main.head };
}

describe("PerLineWrap", () => {
  it("a charwise region wraps only the selected part of its first and last lines", () => {
    // From "ne" of "one" (offset 1) to "thr" of "three" (offset 8 to 11, so the region ends at 11).
    const text = "one\ntwo\nthree";
    const edit = perLine.plan(docOf(text), { first: 1, last: 3 }, { from: 1, to: 11 }, "[[", "]]");
    expect(applied(text, edit).text).toBe("o[[ne]]\n[[two]]\n[[thr]]ee");
  });

  it("a linewise region wraps whole lines", () => {
    const text = "one\ntwo";
    const edit = perLine.plan(docOf(text), { first: 1, last: 2 }, { from: 0, to: 7 }, "[[", "]]");
    expect(applied(text, edit).text).toBe("[[one]]\n[[two]]");
  });

  it("skips blank lines", () => {
    const text = "one\n\n   \ntwo";
    const edit = perLine.plan(docOf(text), { first: 1, last: 4 }, { from: 0, to: 12 }, "[[", "]]");
    expect(applied(text, edit).text).toBe("[[one]]\n\n   \n[[two]]");
  });

  it("puts the caret on the first wrap's opening delimiter", () => {
    const text = "one\ntwo";
    const edit = perLine.plan(docOf(text), { first: 1, last: 2 }, { from: 0, to: 7 }, "[[", "]]");
    expect(applied(text, edit).caret).toBe(0);
  });
});
