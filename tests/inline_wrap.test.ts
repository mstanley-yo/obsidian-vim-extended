import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { InlineWrap } from "../src/features/visual_surround/inline_wrap";

function applied(text: string, edit: ReturnType<InlineWrap["plan"]>) {
  const state = EditorState.create({ doc: text }).update({ changes: edit.changes, selection: { anchor: edit.caret } }).state;
  return { text: state.doc.toString(), caret: state.selection.main.head };
}

describe("InlineWrap", () => {
  const wrap = new InlineWrap();

  it("wraps the region in one pair, caret on the opening delimiter", () => {
    const result = applied("say hello now", wrap.plan(4, 9, '"', '"'));
    expect(result.text).toBe('say "hello" now');
    expect(result.caret).toBe(4);
  });

  it("wraps with a two-character pair", () => {
    expect(applied("note", wrap.plan(0, 4, "[[", "]]")).text).toBe("[[note]]");
  });

  it("an empty region inserts both delimiters", () => {
    expect(applied("ab", wrap.plan(1, 1, "(", ")")).text).toBe("a()b");
  });
});
