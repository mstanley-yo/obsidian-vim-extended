// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VimEngine } from "../src/core/vim_engine";
import type { VimApi } from "../src/core/vim_types";
import { NoteTitleFeature, type NoteTitleDeps } from "../src/title/note_title_feature";

(Range.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = () => [];
(Range.prototype as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => ({
  top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0,
});

let view: EditorView | null = null;
afterEach(() => {
  view?.destroy();
  view = null;
});

function noteEditor() {
  view = new EditorView({ state: EditorState.create({ doc: "body", extensions: [vim()] }), parent: document.body });
  const engine = new VimEngine(() => Vim as unknown as VimApi);
  const press = (...keys: string[]) => keys.forEach((k) => Vim.handleKey(getCM(view!) as never, k, "user"));
  return { engine, press, doc: () => view!.state.doc.toString() };
}

function feature(createSession: NoteTitleDeps["createSession"]) {
  return new NoteTitleFeature({
    activeNote: () => ({ file: {} as never, view: { editor: { focus: vi.fn() } } as never }),
    locator: { find: () => ({}) as HTMLElement, isShown: () => true } as never,
    vim: {} as never,
    rename: vi.fn(async () => ({ ok: true as const })),
    notify: vi.fn(),
    createSession,
  });
}

describe("gt in a note reaches the note title feature through the real engine", () => {
  it("g then t starts one title session and leaves the note text alone", () => {
    const { engine, press, doc } = noteEditor();
    const createSession = vi.fn(() => ({ start: vi.fn(), focus: vi.fn(), close: vi.fn() }));
    const f = feature(createSession);
    f.install(engine);
    f.enable();

    press("g", "t");
    expect(createSession).toHaveBeenCalledTimes(1);
    expect(doc()).toBe("body");
  });

  it("gt does nothing while the toggle is off, and the key is mapped (it works once enabled)", () => {
    const { engine, press } = noteEditor();
    const createSession = vi.fn(() => ({ start: vi.fn(), focus: vi.fn(), close: vi.fn() }));
    const f = feature(createSession);
    f.install(engine);

    press("g", "t");
    expect(createSession).not.toHaveBeenCalled();

    f.enable();
    press("g", "t");
    expect(createSession).toHaveBeenCalledTimes(1);
  });
});
