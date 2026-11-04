import { EditorState, type Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { SURROUNDS } from "../src/features/visual_surround/surround_table";
import { SurroundPlanner } from "../src/features/visual_surround/surround_planner";
import type { SelectionEdit } from "../src/features/visual_surround/selection_edit";

const docOf = (text: string): Text => EditorState.create({ doc: text }).doc;
const planner = new SurroundPlanner();
const byKey = (key: string) => SURROUNDS.find((s) => s.key === key)!;

function applied(text: string, edit: SelectionEdit): string {
  return EditorState.create({ doc: text }).update({ changes: edit.changes }).state.doc.toString();
}

describe("SurroundPlanner, single charwise line: every key uses its inline pair", () => {
  it.each([
    ["g`", "say `hello` now"],
    ['g"', 'say "hello" now'],
    ["g'", "say 'hello' now"],
    ["g(", "say (hello) now"],
    ["g{", "say {hello} now"],
    ["g<", "say <hello> now"],
    ["g[", "say [[hello]] now"],
  ])("%s", (key, expected) => {
    const edit = planner.plan(docOf("say hello now"), [{ from: 4, to: 9 }], false, byKey(key));
    expect(applied("say hello now", edit)).toBe(expected);
  });
});

describe("SurroundPlanner, linewise and multi-line", () => {
  const text = "one\ntwo";
  it.each([
    ['g"', '"one"\ntwo'],
    ["g(", "(one)\ntwo"],
    ["g[", "[[one]]\ntwo"],
  ])("a linewise single line, %s", (key, expected) => {
    expect(applied(text, planner.plan(docOf(text), [{ from: 0, to: 3 }], true, byKey(key)))).toBe(expected);
  });

  it("g` fences a linewise single line", () => {
    expect(applied(text, planner.plan(docOf(text), [{ from: 0, to: 3 }], true, byKey("g`")))).toBe("```\none\n```\ntwo");
  });

  it("a charwise selection over two lines: region keys wrap the region, g[ wraps each line", () => {
    const ranges = [{ from: 0, to: 7 }];
    expect(applied(text, planner.plan(docOf(text), ranges, false, byKey("g{")))).toBe("{one\ntwo}");
    expect(applied(text, planner.plan(docOf(text), ranges, false, byKey("g[")))).toBe("[[one]]\n[[two]]");
    expect(applied(text, planner.plan(docOf(text), ranges, false, byKey("g`")))).toBe("```\none\ntwo\n```");
  });

  it("a block selection (one range per line) gets one fence for g`", () => {
    const three = "abc\ndef\nghi";
    const ranges = [{ from: 1, to: 2 }, { from: 5, to: 6 }, { from: 9, to: 10 }];
    expect(applied(three, planner.plan(docOf(three), ranges, false, byKey("g`")))).toBe("```\nabc\ndef\nghi\n```");
  });
});
