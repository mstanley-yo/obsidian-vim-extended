// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, describe, expect, it } from "vitest";
import { VimEngine } from "../src/core/vim_engine";
import { VimrcLoader, type VimrcError } from "../src/core/vimrc_loader";
import type { VimAdapter, VimApi } from "../src/core/vim_types";

const VIMRC = [
  '" a comment that must not run',
  "nnoremap zq ddp",
  "set strictopt=1",
  "nnoremap zw yyp",
].join("\n");

let view: EditorView | null = null;

// A setter that rejects its value, like the clipboard option does for an unknown value.
Vim.defineOption("strictopt", "", "string", [], (value: string | number) => {
  if (value === "1") throw new Error("strictopt does not take 1");
});

afterEach(() => {
  view?.destroy();
  view = null;
});

function editor(doc: string) {
  view = new EditorView({ state: EditorState.create({ doc, extensions: [vim()] }), parent: document.body });
  const cm = getCM(view) as unknown as VimAdapter;
  const press = (...keys: string[]) => keys.forEach((k) => Vim.handleKey(cm as never, k, "user"));
  return { cm, press, doc: () => view!.state.doc.toString() };
}

describe("vimrc loaded through the real CodeMirror-Vim engine", () => {
  it("runs the mappings, skips comments, and reports a bad line without stopping", async () => {
    const { cm, press, doc } = editor("one\ntwo");
    const engine = new VimEngine(() => Vim as unknown as VimApi);
    const reports: VimrcError[][] = [];
    const loader = new VimrcLoader({
      engine,
      read: async () => VIMRC,
      fileName: () => ".obsidian.vimrc",
      getAdapter: () => cm,
      onErrors: (e) => reports.push(e),
    });
    loader.install();
    expect(await loader.load()).toBe(true);

    expect(reports).toHaveLength(1);
    expect(reports[0]![0]).toMatchObject({ line: 3, text: "set strictopt=1", message: "strictopt does not take 1" });
    expect(engine.isMappedKey("zq")).toBe(true);

    // zq = ddp: delete "one", put it back after "two".
    press("z", "q");
    expect(doc()).toBe("two\none");
    // The mapping after the bad line still works: zw = yyp copies the line the cursor is on ("one") below it.
    press("z", "w");
    expect(doc()).toBe("two\none\none");
  });

  it("defines iunmap/nunmap/vunmap so a vimrc can remove a mapping", async () => {
    const { cm, press, doc } = editor("a\nb");
    const engine = new VimEngine(() => Vim as unknown as VimApi);
    const loader = new VimrcLoader({
      engine,
      read: async () => "nnoremap zx dd\nnunmap zx",
      fileName: () => ".obsidian.vimrc",
      getAdapter: () => cm,
      onErrors: () => {},
    });
    loader.install();
    await loader.load();
    press("z", "x");
    // The mapping is gone, so zx is not dd: the document is unchanged.
    expect(doc()).toBe("a\nb");
  });
});
