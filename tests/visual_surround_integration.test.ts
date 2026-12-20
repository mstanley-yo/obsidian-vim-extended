// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, describe, expect, it } from "vitest";
import type { VimBridge } from "../src/core/vim_bridge";
import { VimVisualAction } from "../src/core/vim_visual_action";
import type { VimAdapter } from "../src/core/vim_types";
import { VisualSurroundFeature } from "../src/features/visual_surround/visual_surround_feature";

// jsdom has no layout: CodeMirror measures selections while visual mode draws them, and vertical motions (j, k)
// in visual mode depend on layout. These tests use horizontal motions across a line break.
(Range.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = () => [];
(Range.prototype as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => ({
  top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0,
});

const views = new Map<VimAdapter, EditorView>();
const visualAction = new VimVisualAction((cm) => views.get(cm) ?? null);
// The bridge's registerVisualAction, without Obsidian: same class, same engine object.
const fakeBridge = {
  registerVisualAction: (keys: string, handler: Parameters<VimVisualAction["register"]>[2]) =>
    visualAction.register(Vim as never, keys, handler),
} as unknown as VimBridge;

let view: EditorView | null = null;

function setup(doc: string, cursor = 0) {
  view = new EditorView({ state: EditorState.create({ doc, extensions: [vim()] }), parent: document.body });
  const cm = getCM(view) as unknown as VimAdapter;
  views.set(cm, view);
  view.dispatch({ selection: { anchor: cursor } });
  const keys = (...ks: string[]) => ks.forEach((k) => Vim.handleKey(cm as never, k, "user"));
  return {
    keys,
    doc: () => view!.state.doc.toString(),
    visualMode: () => Boolean((cm as unknown as { state: { vim?: { visualMode?: boolean } } }).state.vim?.visualMode),
  };
}

afterEach(() => {
  if (view) views.delete(getCM(view) as unknown as VimAdapter);
  view?.destroy();
  view = null;
});

// Each key with the expected result for: a charwise word, a linewise line, a charwise selection over two lines.
const EXPECTED: Array<[key: string, word: string, linewise: string, multi: string]> = [
  ["g`", "say `hello` now", "```\none\n```\ntwo", "```\none\ntwo\n```"],
  ['g"', 'say "hello" now', '"one"\ntwo', '"one\ntwo"'],
  ["g'", "say 'hello' now", "'one'\ntwo", "'one\ntwo'"],
  ["g(", "say (hello) now", "(one)\ntwo", "(one\ntwo)"],
  ["g{", "say {hello} now", "{one}\ntwo", "{one\ntwo}"],
  ["g<", "say <hello> now", "<one>\ntwo", "<one\ntwo>"],
  ["g[", "say [[hello]] now", "[[one]]\ntwo", "[[one]]\n[[two]]"],
];

describe("visual surround keys in the real engine", () => {
  it.each(EXPECTED)("%s on a charwise word", (key, word) => {
    const t = setup("say hello now", 4);
    new VisualSurroundFeature().enable(fakeBridge);
    t.keys("v", "e", ...key.split(""));
    expect(t.doc()).toBe(word);
  });

  it.each(EXPECTED)("%s on a linewise line", (key, _word, linewise) => {
    const t = setup("one\ntwo");
    new VisualSurroundFeature().enable(fakeBridge);
    t.keys("V", ...key.split(""));
    expect(t.doc()).toBe(linewise);
  });

  it.each(EXPECTED)("%s on a charwise selection over two lines", (key, _word, _linewise, multi) => {
    const t = setup("one\ntwo");
    new VisualSurroundFeature().enable(fakeBridge);
    // v at "o" of one, w to "t" of two, e to the end of "two".
    t.keys("v", "w", "e", ...key.split(""));
    expect(t.doc()).toBe(multi);
  });

  it("leaves visual mode after the key", () => {
    const t = setup("one\ntwo");
    new VisualSurroundFeature().enable(fakeBridge);
    t.keys("V", "g", '"');
    expect(t.visualMode()).toBe(false);
  });

  it("does nothing once the feature is disabled", () => {
    const t = setup("one\ntwo");
    const feature = new VisualSurroundFeature();
    feature.enable(fakeBridge);
    feature.disable();
    t.keys("v", "e", "g", '"');
    expect(t.doc()).toBe("one\ntwo");
    expect(t.visualMode()).toBe(true);
  });
});
