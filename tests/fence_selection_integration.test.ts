// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, describe, expect, it } from "vitest";
import type { VimBridge } from "../src/core/vim_bridge";
import { VimVisualAction } from "../src/core/vim_visual_action";
import type { VimAdapter } from "../src/core/vim_types";
import { FenceSelectionFeature } from "../src/features/fence_selection/fence_selection_feature";

// jsdom has no layout: CodeMirror measures selections while visual mode draws them, and vertical motions
// (j, k) in visual mode depend on layout. The tests use horizontal motions that cross a line break.
(Range.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = () => [];
(Range.prototype as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => ({
  top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0,
});

const views = new Map<VimAdapter, EditorView>();
const visualAction = new VimVisualAction((cm) => views.get(cm) ?? null);
// The bridge's registerVisualAction, without Obsidian: same class, same engine object.
const fakeBridge = { registerVisualAction: (keys: string, handler: Parameters<VimVisualAction["register"]>[2]) => visualAction.register(Vim as never, keys, handler) } as unknown as VimBridge;

let view: EditorView | null = null;

function setup(doc: string, cursor = 0) {
  let transactions = 0;
  view = new EditorView({
    state: EditorState.create({ doc, extensions: [vim(), EditorView.updateListener.of((u) => { if (u.docChanged) transactions++; })] }),
    parent: document.body,
  });
  const cm = getCM(view) as unknown as VimAdapter;
  views.set(cm, view);
  view.dispatch({ selection: { anchor: cursor } });
  const keys = (...ks: string[]) => ks.forEach((k) => Vim.handleKey(cm as never, k, "user"));
  return {
    keys,
    doc: () => view!.state.doc.toString(),
    head: () => view!.state.selection.main.head,
    visualMode: () => Boolean((cm as unknown as { state: { vim?: { visualMode?: boolean } } }).state.vim?.visualMode),
    transactions: () => transactions,
  };
}

afterEach(() => {
  if (view) views.delete(getCM(view) as unknown as VimAdapter);
  view?.destroy();
  view = null;
});

describe("visual g` in the real engine", () => {
  it("a selection over two lines is fenced above and below", () => {
    const { keys, doc } = setup("one\ntwo\nthree\nfour");
    new FenceSelectionFeature().enable(fakeBridge);
    // v at "o" of one, w to "t" of two, e to the end of "two".
    keys("v", "w", "e", "g", "`");
    expect(doc()).toBe("```\none\ntwo\n```\nthree\nfour");
  });

  it("the fence is one change, and the mode is normal afterwards", () => {
    const { keys, transactions, visualMode } = setup("one\ntwo\nthree");
    new FenceSelectionFeature().enable(fakeBridge);
    keys("v", "w", "e", "g", "`");
    expect(transactions()).toBe(1);
    expect(visualMode()).toBe(false);
  });

  it("the caret lands on the first content line inside the fence", () => {
    const { keys, head } = setup("one\ntwo\nthree");
    new FenceSelectionFeature().enable(fakeBridge);
    keys("v", "w", "e", "g", "`");
    expect(head()).toBe("```\n".length);
  });

  it("V w e (a linewise selection over two lines) gets the fence", () => {
    const { keys, doc } = setup("one\ntwo\nthree\nfour");
    new FenceSelectionFeature().enable(fakeBridge);
    keys("V", "w", "e", "g", "`");
    expect(doc()).toBe("```\none\ntwo\n```\nthree\nfour");
  });

  it("V on one line gets the fence, not the inline wrap", () => {
    const { keys, doc } = setup("one\ntwo");
    new FenceSelectionFeature().enable(fakeBridge);
    keys("V", "g", "`");
    expect(doc()).toBe("```\none\n```\ntwo");
  });

  it("a single-line visual selection gets the inline wrap", () => {
    const { keys, doc } = setup("say hello now", 4);
    new FenceSelectionFeature().enable(fakeBridge);
    keys("v", "e", "g", "`");
    expect(doc()).toBe("say `hello` now");
  });

  it("does nothing once the feature is disabled", () => {
    const { keys, doc, visualMode } = setup("one\ntwo");
    const feature = new FenceSelectionFeature();
    feature.enable(fakeBridge);
    feature.disable();
    keys("v", "w", "e", "g", "`");
    expect(doc()).toBe("one\ntwo");
    expect(visualMode()).toBe(true);
  });
});
