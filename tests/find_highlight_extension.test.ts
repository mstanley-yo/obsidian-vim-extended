import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { findHighlightExtension, setCharSearch } from "../src/features/find_highlight/find_highlight_extension";

function marked(state: EditorState): string[] {
  const out: string[] = [];
  for (const source of state.facet(EditorView.decorations)) {
    if (typeof source === "function") continue;
    source.between(0, state.doc.length, (from, to) => {
      out.push(`${from}:${state.sliceDoc(from, to)}`);
    });
  }
  return out;
}

const base = () =>
  EditorState.create({ doc: "foo boo\nxoxo", extensions: [findHighlightExtension()] });
const searched = () => base().update({ effects: setCharSearch.of({ char: "o", cursor: 1 }) }).state;

describe("findHighlightExtension", () => {
  it("marks every searched char on the cursor line except the cursor cell", () => {
    expect(marked(searched())).toEqual(["2:o", "5:o", "6:o"]);
  });

  it("uses the line of the cursor, not other lines", () => {
    const state = base().update({ effects: setCharSearch.of({ char: "o", cursor: 9 }) }).state;
    expect(marked(state)).toEqual(["11:o"]);
  });

  it("clears on a null effect", () => {
    expect(marked(searched().update({ effects: setCharSearch.of(null) }).state)).toEqual([]);
  });

  it("clears when the document changes", () => {
    expect(marked(searched().update({ changes: { from: 0, insert: "x" } }).state)).toEqual([]);
  });

  it("keeps the marks while the selection stays on the line and clears when it leaves", () => {
    expect(marked(searched().update({ selection: { anchor: 4 } }).state)).toEqual(["2:o", "5:o", "6:o"]);
    expect(marked(searched().update({ selection: { anchor: 9 } }).state)).toEqual([]);
  });

  it("adds the vim-ext-find-active editor class exactly while marks are active", () => {
    const classes = (state: EditorState) =>
      state.facet(EditorView.editorAttributes).map((a) => (typeof a === "function" ? {} : a).class);
    expect(classes(base())).not.toContain("vim-ext-find-active");
    expect(classes(searched())).toContain("vim-ext-find-active");
    expect(classes(searched().update({ effects: setCharSearch.of(null) }).state)).not.toContain(
      "vim-ext-find-active",
    );
  });

  it("ignores a cursor outside the document", () => {
    const state = base().update({ effects: setCharSearch.of({ char: "o", cursor: 999 }) }).state;
    expect(marked(state)).toEqual([]);
  });
});
