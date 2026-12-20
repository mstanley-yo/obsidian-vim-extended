import { EditorState, type Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { CodeFence } from "../src/features/visual_surround/code_fence";

const docOf = (text: string): Text => EditorState.create({ doc: text }).doc;
const fence = new CodeFence();
const BACKTICKS = { open: "```", close: "```" };

function applied(text: string, edit: ReturnType<CodeFence["plan"]>) {
  const state = EditorState.create({ doc: text }).update({ changes: edit.changes, selection: { anchor: edit.caret } }).state;
  return { text: state.doc.toString(), caret: state.selection.main.head };
}

describe("CodeFence", () => {
  it("puts the block pair above the first line and below the last line", () => {
    const text = "one\ntwo\nthree";
    expect(applied(text, fence.plan(docOf(text), { first: 1, last: 2 }, BACKTICKS)).text).toBe("```\none\ntwo\n```\nthree");
  });

  it("copies the first line's indentation to both lines", () => {
    const text = "- item\n  nested one\n  nested two\nafter";
    expect(applied(text, fence.plan(docOf(text), { first: 2, last: 3 }, BACKTICKS)).text).toBe(
      "- item\n  ```\n  nested one\n  nested two\n  ```\nafter",
    );
  });

  it("closes on the last line of the document without a trailing newline", () => {
    const text = "one\ntwo";
    expect(applied(text, fence.plan(docOf(text), { first: 1, last: 2 }, BACKTICKS)).text).toBe("```\none\ntwo\n```");
  });

  it("puts the caret at the start of the first content line", () => {
    const text = "one\ntwo\nthree";
    const result = applied(text, fence.plan(docOf(text), { first: 2, last: 3 }, BACKTICKS));
    expect(result.text).toBe("one\n```\ntwo\nthree\n```");
    expect(result.caret).toBe("one\n```\n".length);
  });
});
