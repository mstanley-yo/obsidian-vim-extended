// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";
import { findHighlightExtension, setCharSearch } from "../src/features/find_highlight/find_highlight_extension";

let view: EditorView | null = null;

function setup(doc: string) {
  view = new EditorView({ state: EditorState.create({ doc, extensions: [findHighlightExtension()] }), parent: document.body });
  const v = view;
  return {
    view: v,
    search: (char: string, cursor: number) => v.dispatch({ effects: setCharSearch.of({ char, cursor }) }),
    marks: () => Array.from(v.contentDOM.querySelectorAll(".vim-ext-find-target")).map((el) => el.textContent),
    active: () => v.dom.classList.contains("vim-ext-find-active"),
    select: (anchor: number) => v.dispatch({ selection: { anchor } }),
  };
}

afterEach(() => {
  view?.destroy();
  view = null;
});

// "foo boo\nxoxo": o at 1,2,5,6 (line 1) and 9,11 (line 2)
const DOC = "foo boo\nxoxo";

describe("findHighlightExtension", () => {
  it("marks every occurrence on screen except the cursor cell, across lines", () => {
    const t = setup(DOC);
    t.search("o", 1);
    expect(t.marks()).toEqual(["o", "o", "o", "o", "o"]);
    expect(t.active()).toBe(true);
  });

  it("marks both cases of a letter", () => {
    const t = setup("aKk\nK");
    t.search("k", 0);
    expect(t.marks()).toEqual(["K", "k", "K"]);
  });

  it("marks nothing when the cursor cell is the only match", () => {
    const t = setup("abc\ndef");
    t.search("a", 0);
    expect(t.marks()).toEqual([]);
  });

  it("clears on a null effect", () => {
    const t = setup(DOC);
    t.search("o", 1);
    t.view.dispatch({ effects: setCharSearch.of(null) });
    expect(t.marks()).toEqual([]);
    expect(t.active()).toBe(false);
  });

  it("clears when the document changes", () => {
    const t = setup(DOC);
    t.search("o", 1);
    t.view.dispatch({ changes: { from: 0, insert: "x" } });
    expect(t.marks()).toEqual([]);
  });

  it("keeps the marks while the selection stays on the search line, and clears when it leaves", () => {
    const t = setup(DOC);
    t.search("o", 1);
    t.select(4);
    expect(t.marks()).toHaveLength(5);
    t.select(9);
    expect(t.marks()).toEqual([]);
  });

  it("ignores a cursor outside the document", () => {
    const t = setup(DOC);
    t.search("o", 999);
    expect(t.marks()).toEqual([]);
    expect(t.active()).toBe(false);
  });
});
