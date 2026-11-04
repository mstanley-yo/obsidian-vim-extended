// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { LineCharSearch } from "../src/core/line_char_search";
import type { CharSearchResolver } from "../src/core/char_search_request";
import { VimCharSearchMotions } from "../src/core/vim_char_search_motions";
import type { VimAdapter } from "../src/core/vim_types";
import { PageCharSearch } from "../src/features/page_char_search/page_char_search";

// The real engine, with our motions installed the way VimBridge installs them.
const page = new PageCharSearch();
const line = new LineCharSearch();
let resolver: CharSearchResolver = (request) => page.resolve(request);
const views = new Map<VimAdapter, EditorView>();

beforeAll(() => {
  const motions = new VimCharSearchMotions(
    (cm) => views.get(cm) ?? null,
    () => resolver,
  );
  expect(motions.install(Vim as never)).toBe(true);
});

let view: EditorView | null = null;

function setup(doc: string, cursor = 0) {
  view = new EditorView({ state: EditorState.create({ doc, extensions: [vim()] }), parent: document.body });
  const cm = getCM(view) as unknown as VimAdapter;
  views.set(cm, view);
  view.dispatch({ selection: { anchor: cursor } });
  const keys = (...ks: string[]) => ks.forEach((k) => Vim.handleKey(cm as never, k, "user"));
  const head = () => view!.state.selection.main.head;
  const searched = () =>
    (Vim as unknown as { getVimGlobalState_(): { lastCharacterSearch: { selectedCharacter: string } } })
      .getVimGlobalState_().lastCharacterSearch.selectedCharacter;
  return { keys, head, searched, doc: () => view!.state.doc.toString() };
}

afterEach(() => {
  if (view) views.delete(getCM(view) as unknown as VimAdapter);
  view?.destroy();
  view = null;
  resolver = (request) => page.resolve(request);
});

// "a-b\nc-d\ne-f" offsets: a0 -1 b2 \n3 c4 -5 d6 \n7 e8 -9 f10
const DOC = "a-b\nc-d\ne-f";

describe("page-wide char search in the real Vim engine", () => {
  it("f reaches a match on another line", () => {
    const { keys, head } = setup(DOC);
    keys("f", "d");
    expect(head()).toBe(6);
  });

  it("F reaches a match on an earlier line", () => {
    const { keys, head } = setup(DOC, 10);
    keys("F", "c");
    expect(head()).toBe(4);
  });

  it("counts count matches on the page", () => {
    const { keys, head } = setup(DOC);
    keys("2", "f", "-");
    expect(head()).toBe(5);
  });

  it("t stops one character before the match, on another line", () => {
    const { keys, head } = setup(DOC);
    keys("t", "f");
    expect(head()).toBe(9);
  });

  it("; and , repeat the search across lines and keep the character", () => {
    const { keys, head, searched } = setup(DOC);
    keys("f", "-");
    expect(head()).toBe(1);
    keys(";");
    expect(head()).toBe(5);
    keys(";");
    expect(head()).toBe(9);
    keys(",");
    expect(head()).toBe(5);
    expect(searched()).toBe("-");
  });

  it("operators use the page-wide motion: d f d deletes through the match on the next line", () => {
    const { keys, doc } = setup(DOC);
    keys("d", "f", "d");
    // Offsets 0..6 (inclusive of the d on line 2) are removed.
    expect(doc()).toBe("\ne-f");
  });

  it("fk reaches a capital K on another line, and ; repeats across both cases", () => {
    // "a-b\nc-K\ne-k": K at 6, k at 10
    const { keys, head } = setup("a-b\nc-K\ne-k");
    keys("f", "k");
    expect(head()).toBe(6);
    keys(";");
    expect(head()).toBe(10);
    keys(",");
    expect(head()).toBe(6);
  });

  it("a match off the page does not move the cursor", () => {
    const { keys, head } = setup(DOC);
    resolver = () => null;
    keys("f", "z");
    expect(head()).toBe(0);
  });

  it("the line-only resolver keeps Vim's line-bound behaviour", () => {
    const { keys, head } = setup(DOC);
    resolver = (request) => line.resolve(request);
    keys("f", "d");
    expect(head()).toBe(0);
  });
});
