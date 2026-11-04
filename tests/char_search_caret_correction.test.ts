// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { VimCharSearchMotions } from "../src/core/vim_char_search_motions";
import type { VimAdapter } from "../src/core/vim_types";
import { PageCharSearch } from "../src/features/page_char_search/page_char_search";

// Obsidian moves a caret that lands right after a backtick back by one, once. This test models that with a
// transaction extender that does it exactly once, then checks the char search still ends on the target.
const page = new PageCharSearch();
const views = new Map<VimAdapter, EditorView>();

beforeAll(() => {
  new VimCharSearchMotions(
    (cm) => views.get(cm) ?? null,
    () => (request) => page.resolve(request),
  ).install(Vim as never);
});

let view: EditorView | null = null;

function setup(doc: string, cursorMovesBackOnce: boolean) {
  let armed = cursorMovesBackOnce;
  const filter = EditorState.transactionFilter.of((tr) => {
    if (!armed || tr.docChanged || !tr.selection) return tr;
    const head = tr.newSelection.main.head;
    if (head > 0 && doc[head - 1] === "`") {
      armed = false;
      return { selection: { anchor: head - 1 } };
    }
    return tr;
  });
  view = new EditorView({ state: EditorState.create({ doc, extensions: [vim(), filter] }), parent: document.body });
  const cm = getCM(view) as unknown as VimAdapter;
  views.set(cm, view);
  const keys = (...ks: string[]) => ks.forEach((k) => Vim.handleKey(cm as never, k, "user"));
  return { keys, head: () => view!.state.selection.main.head, doc: () => view!.state.doc.toString() };
}

// The correction runs in a microtask; a real timer would also let jsdom run CodeMirror measurement after destroy.
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

afterEach(() => {
  if (view) views.delete(getCM(view) as unknown as VimAdapter);
  view?.destroy();
  view = null;
});

describe("caret correction after a char search", () => {
  it("f lands on the character even when the caret is moved back once right after a backtick", async () => {
    const t = setup("a `x` b", true);
    t.keys("f", "x");
    await settle();
    expect(t.head()).toBe(3);
  });

  it("does not run for an operator: d f x still deletes up to and including the target", async () => {
    const t = setup("a `x` b", false);
    t.keys("d", "f", "x");
    await settle();
    // Deletes "a `x" (through the x), leaving the backtick and the rest.
    expect(t.doc()).toBe("` b");
    // The caret stays where the delete left it, at the start of the deleted range.
    expect(t.head()).toBe(0);
  });
});
