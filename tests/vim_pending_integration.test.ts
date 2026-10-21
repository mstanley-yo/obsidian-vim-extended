// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, describe, expect, it } from "vitest";
import { pendingCharMotion } from "../src/core/pending_char_motion";

// Real Vim engine (the one Obsidian embeds) driven through handleKey: verifies the
// keyBuffer contract that VimBridge relies on.
let view: EditorView | null = null;

function setup(doc: string) {
  view = new EditorView({ state: EditorState.create({ doc, extensions: [vim()] }), parent: document.body });
  const cm = getCM(view);
  if (!cm) throw new Error("no vim adapter");
  const keys = (...ks: string[]) => ks.forEach((k) => Vim.handleKey(cm, k, "user"));
  const pending = () =>
    pendingCharMotion((cm.state.vim as { inputState: { keyBuffer: string[] } }).inputState.keyBuffer);
  return { cm, keys, pending, view };
}

afterEach(() => {
  view?.destroy();
  view = null;
});

describe("pending f/F/t/T in the real Vim engine", () => {
  it.each(["f", "F", "t", "T"])("%s is pending until its target char arrives", (m) => {
    const { keys, pending } = setup("hello world");
    keys(m);
    expect(pending()).toBe(m);
    keys("o");
    expect(pending()).toBeNull();
  });

  it("is pending after a count, after an operator and in visual mode", () => {
    const { keys, pending } = setup("hello world");
    keys("2", "f");
    expect(pending()).toBe("f");
    keys("<Esc>");
    expect(pending()).toBeNull();
    keys("d", "t");
    expect(pending()).toBe("t");
    keys("o");
    expect(pending()).toBeNull();
    keys("v", "f");
    expect(pending()).toBe("f");
  });

  it("is cancelled by Escape and signals vim-command-done", () => {
    const { cm, keys, pending } = setup("hello world");
    let done = 0;
    cm.on("vim-command-done", () => done++);
    keys("f");
    expect(pending()).toBe("f");
    keys("<Esc>");
    expect(pending()).toBeNull();
    expect(done).toBeGreaterThan(0);
  });

  it("reports the Vim cursor offset through the adapter", () => {
    const { cm, keys } = setup("hello world");
    keys("w");
    expect(cm.indexFromPos(cm.getCursor("head"))).toBe(6);
  });

  it("puts the yanked text in the unnamed register", () => {
    const { keys } = setup("hello world");
    keys("y", "w");
    expect(Vim.getRegisterController().getRegister('"').toString()).toBe("hello ");
  });
});
