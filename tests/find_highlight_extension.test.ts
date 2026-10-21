import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { findHighlightExtension, setPendingFind } from "../src/features/find_highlight/find_highlight_extension";

function marked(state: EditorState): string[] {
  const out: string[] = [];
  for (const source of state.facet(EditorView.decorations)) {
    const set = typeof source === "function" ? null : source;
    set?.between(0, state.doc.length, (from, to) => {
      out.push(state.sliceDoc(from, to));
    });
  }
  return out;
}

const base = () => EditorState.create({ doc: "hello world\nsecond line", extensions: [findHighlightExtension()] });

describe("findHighlightExtension", () => {
  it("marks targets only on the cursor line", () => {
    const state = base().update({ effects: setPendingFind.of({ motion: "f", cursor: 0 }) }).state;
    expect(marked(state)).toEqual(["e", "l", "o", "w", "r", "d"]);
  });

  it("F marks the left side only", () => {
    const state = base().update({ effects: setPendingFind.of({ motion: "F", cursor: 5 }) }).state;
    expect(marked(state)).toEqual(["h", "e", "l", "o"]);
  });

  it("clears on a null effect", () => {
    let state = base().update({ effects: setPendingFind.of({ motion: "f", cursor: 0 }) }).state;
    state = state.update({ effects: setPendingFind.of(null) }).state;
    expect(marked(state)).toEqual([]);
  });

  it("clears when the selection or document changes", () => {
    const pending = base().update({ effects: setPendingFind.of({ motion: "f", cursor: 0 }) }).state;
    expect(marked(pending.update({ selection: { anchor: 3 } }).state)).toEqual([]);
    expect(marked(pending.update({ changes: { from: 0, insert: "x" } }).state)).toEqual([]);
  });

  it("ignores a cursor outside the document", () => {
    const state = base().update({ effects: setPendingFind.of({ motion: "f", cursor: 999 }) }).state;
    expect(marked(state)).toEqual([]);
  });
});
