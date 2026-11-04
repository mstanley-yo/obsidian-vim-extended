import { EditorState, type Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { CodeFence } from "../src/features/fence_selection/code_fence";
import { FenceSelectionPlanner } from "../src/features/fence_selection/fence_selection_planner";
import { InlineWrap } from "../src/features/fence_selection/inline_wrap";
import type { SelectionEdit } from "../src/features/fence_selection/selection_edit";
import { SelectionLines } from "../src/features/fence_selection/selection_lines";

const docOf = (text: string): Text => EditorState.create({ doc: text }).doc;

/** Applies an edit the way the feature does, and returns the new text and caret. */
function applied(text: string, edit: SelectionEdit) {
  const state = EditorState.create({ doc: text }).update({
    changes: edit.changes,
    selection: { anchor: edit.caret },
  }).state;
  return { text: state.doc.toString(), caret: state.selection.main.head };
}

describe("SelectionLines", () => {
  const lines = new SelectionLines();

  it("a selection inside one line is single-line", () => {
    const doc = docOf("one\ntwo\nthree");
    expect(lines.of(doc, [{ from: 5, to: 7 }])).toEqual({ first: 2, last: 2 });
  });

  it("a charwise selection over two lines spans both", () => {
    const doc = docOf("one\ntwo\nthree");
    expect(lines.of(doc, [{ from: 1, to: 6 }])).toEqual({ first: 1, last: 2 });
  });

  it("a selection that ends at the start of the next line does not include that line", () => {
    const doc = docOf("one\ntwo\nthree");
    // to = 4 is the start of "two": only "one" is selected.
    expect(lines.of(doc, [{ from: 0, to: 4 }])).toEqual({ first: 1, last: 1 });
  });

  it("a linewise selection covers whole lines", () => {
    const doc = docOf("one\ntwo\nthree\nfour");
    expect(lines.of(doc, [{ from: 0, to: 7 }])).toEqual({ first: 1, last: 2 });
  });

  it("works on the last line of the document", () => {
    const doc = docOf("one\ntwo");
    expect(lines.of(doc, [{ from: 4, to: 7 }])).toEqual({ first: 2, last: 2 });
  });

  it("an empty selection is single-line", () => {
    expect(lines.of(docOf("one\ntwo"), [{ from: 5, to: 5 }])).toEqual({ first: 2, last: 2 });
  });

  it("a block selection spans from its first line to its last line", () => {
    // One range per line, as CodeMirror represents a Ctrl+V block.
    const doc = docOf("abc\ndef\nghi");
    expect(lines.of(doc, [{ from: 1, to: 2 }, { from: 5, to: 6 }, { from: 9, to: 10 }])).toEqual({ first: 1, last: 3 });
  });
});

describe("CodeFence", () => {
  const fence = new CodeFence();

  it("puts a fence above the first line and below the last line", () => {
    const text = "one\ntwo\nthree";
    const edit = fence.plan(docOf(text), { first: 1, last: 2 });
    expect(applied(text, edit).text).toBe("```\none\ntwo\n```\nthree");
  });

  it("copies the first line's indentation to both fence lines", () => {
    const text = "- item\n  nested one\n  nested two\nafter";
    const edit = fence.plan(docOf(text), { first: 2, last: 3 });
    expect(applied(text, edit).text).toBe("- item\n  ```\n  nested one\n  nested two\n  ```\nafter");
  });

  it("closes the fence on the last line of the document without a trailing newline", () => {
    const text = "one\ntwo";
    const edit = fence.plan(docOf(text), { first: 1, last: 2 });
    expect(applied(text, edit).text).toBe("```\none\ntwo\n```");
  });

  it("puts the caret at the start of the first content line", () => {
    const text = "one\ntwo\nthree";
    const result = applied(text, fence.plan(docOf(text), { first: 2, last: 3 }));
    expect(result.text).toBe("one\n```\ntwo\nthree\n```");
    expect(result.caret).toBe("one\n```\n".length);
  });
});

describe("InlineWrap", () => {
  const wrap = new InlineWrap();

  it("wraps the selection in single backticks, caret on the opening one", () => {
    const text = "say hello now";
    const result = applied(text, wrap.plan(4, 9));
    expect(result.text).toBe("say `hello` now");
    expect(result.caret).toBe(4);
  });

  it("an empty selection inserts two backticks", () => {
    expect(applied("ab", wrap.plan(1, 1)).text).toBe("a``b");
  });
});

describe("FenceSelectionPlanner", () => {
  const planner = new FenceSelectionPlanner();

  it("single-line selections get the inline wrap", () => {
    const text = "say hello now";
    expect(applied(text, planner.plan(docOf(text), [{ from: 4, to: 9 }], false)).text).toBe("say `hello` now");
  });

  it("multi-line selections get the fence", () => {
    const text = "one\ntwo\nthree";
    expect(applied(text, planner.plan(docOf(text), [{ from: 0, to: 7 }], false)).text).toBe("```\none\ntwo\n```\nthree");
  });

  it("a linewise selection on one line gets the fence, not the inline wrap", () => {
    const text = "one\ntwo";
    expect(applied(text, planner.plan(docOf(text), [{ from: 0, to: 3 }], true)).text).toBe("```\none\n```\ntwo");
  });

  it("a linewise selection over several lines gets the fence", () => {
    const text = "one\ntwo\nthree";
    expect(applied(text, planner.plan(docOf(text), [{ from: 0, to: 7 }], true)).text).toBe("```\none\ntwo\n```\nthree");
  });

  it("a block selection gets one fence around its lines", () => {
    const text = "abc\ndef\nghi";
    const ranges = [{ from: 1, to: 2 }, { from: 5, to: 6 }, { from: 9, to: 10 }];
    expect(applied(text, planner.plan(docOf(text), ranges, false)).text).toBe("```\nabc\ndef\nghi\n```");
  });
});
