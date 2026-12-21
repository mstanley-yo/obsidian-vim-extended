// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import type { TFile } from "obsidian";
import { Vim, getCM } from "@replit/codemirror-vim";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BundledTitleVim } from "../src/title/bundled_title_vim";
import { TitleSession, type TitleOutcome } from "../src/title/title_session";
import type { RenameResult } from "../src/title/title_result";

// jsdom has no layout. CodeMirror needs a non-empty rect to place the cursor, so every rect is 8x16 px.
const rect = { top: 0, left: 0, right: 8, bottom: 16, width: 8, height: 16, x: 0, y: 0, toJSON() {} };
(Range.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = () => [rect];
(Range.prototype as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => rect;
(Element.prototype as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => rect;

const file = { path: "old.md" } as unknown as TFile;
let sessions: TitleSession[] = [];

interface Harness {
  element: HTMLElement;
  rename: ReturnType<typeof vi.fn<(f: TFile, t: string) => Promise<RenameResult>>>;
  notify: ReturnType<typeof vi.fn<(m: string) => void>>;
  ends: TitleOutcome[];
  session: TitleSession;
  view: () => EditorView;
  press: (...keys: string[]) => void;
  /** Types text at the cursor, as the keyboard does in insert mode (Vim's handleKey does not insert letters). */
  type: (text: string) => void;
  escape: () => void;
  blur: () => void;
  text: () => string;
}

function start(title: string, rename: RenameResult = { ok: true }): Harness {
  const parent = document.createElement("div");
  const element = document.createElement("div");
  element.className = "inline-title";
  element.textContent = title;
  parent.appendChild(element);
  document.body.appendChild(parent);
  const renameFn = vi.fn(async () => rename);
  const notify = vi.fn();
  const ends: TitleOutcome[] = [];
  const session = new TitleSession({
    file,
    element,
    vim: new BundledTitleVim(),
    rename: renameFn,
    notify,
    onEnd: (o) => ends.push(o),
  });
  session.start();
  sessions.push(session);
  // Keep the editor from before the session can end: the session destroys it on commit.
  const editor = EditorView.findFromDOM(parent.querySelector(".cm-editor") as HTMLElement)!;
  return {
    element,
    rename: renameFn,
    notify,
    ends,
    session,
    view: () => editor,
    press: (...keys) => keys.forEach((k) => Vim.handleKey(getCM(editor)! as never, k, "user")),
    type: (text) => editor.dispatch({ changes: { from: editor.state.selection.main.head, insert: text } }),
    escape: () => editor.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
    blur: () => editor.contentDOM.dispatchEvent(new FocusEvent("blur")),
    text: () => editor.state.doc.toString(),
  };
}

// Obsidian's rename is awaited inside the session; let the pending promise settle.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  sessions = [];
});

afterEach(() => {
  for (const s of sessions) s.close();
  document.body.innerHTML = "";
});

describe("TitleSession", () => {
  it("hides the inline title, shows the editor with the text, and rests on the last character", () => {
    const h = start("say hello now");
    expect(h.element.style.display).toBe("none");
    expect(h.text()).toBe("say hello now");
    expect(h.view().state.selection.main.head).toBe("say hello now".length - 1);
  });

  it("motions and operators edit the title: 0 then dw deletes the first word", async () => {
    const h = start("say hello now");
    h.press("0", "d", "w");
    expect(h.text()).toBe("hello now");
  });

  it("cw replaces a word; u undoes a Vim operation", () => {
    const h = start("say hello now");
    h.press("0", "c", "w");
    h.type("x");
    h.press("<Esc>");
    expect(h.text()).toBe("x hello now");
  });

  it("u undoes the last Vim operation in the title", () => {
    const h = start("say hello now");
    h.press("0", "d", "w");
    expect(h.text()).toBe("hello now");
    h.press("u");
    expect(h.text()).toBe("say hello now");
  });

  it("Esc in normal mode commits the trimmed title once and restores the inline title", async () => {
    const h = start("say hello now");
    h.press("0", "d", "w");
    h.escape();
    await settle();
    expect(h.rename).toHaveBeenCalledTimes(1);
    expect(h.rename.mock.calls[0]![1]).toBe("hello now");
    expect(h.ends).toEqual([{ kind: "committed", title: "hello now" }]);
    expect(h.element.style.display).toBe("");
  });

  it("Esc in insert mode does not commit", async () => {
    const h = start("say hello now");
    h.press("i");
    h.escape();
    await settle();
    expect(h.rename).not.toHaveBeenCalled();
    expect(h.ends).toHaveLength(0);
  });

  it("a failed rename on Esc notifies and stays open so the title can be fixed", async () => {
    const h = start("say hello now", { ok: false, reason: "name taken" });
    h.escape();
    await settle();
    expect(h.notify).toHaveBeenCalledWith("name taken");
    expect(h.ends).toHaveLength(0);
    expect(h.element.style.display).toBe("none");
  });

  it("a blur commits; a failed rename on blur reverts and ends the session", async () => {
    const h = start("say hello now", { ok: false, reason: "forbidden character" });
    h.blur();
    await settle();
    expect(h.notify).toHaveBeenCalledWith("forbidden character");
    expect(h.ends).toEqual([{ kind: "cancelled" }]);
    expect(h.element.style.display).toBe("");
  });

  it("ends only once: Esc and a later blur do not rename twice", async () => {
    const h = start("say hello now");
    h.escape();
    await settle();
    h.blur();
    h.escape();
    await settle();
    expect(h.rename).toHaveBeenCalledTimes(1);
    expect(h.ends).toHaveLength(1);
  });

  it("insert mode draws a line cursor element, as the note editor does", async () => {
    const h = start("say hello now");
    h.press("i");
    await new Promise((r) => setTimeout(r, 50)); // CodeMirror draws the cursor on its next animation frame
    // The line cursor is drawn by CodeMirror's drawSelection layer; the blink rule in styles.css needs it.
    expect(h.view().dom.querySelectorAll(".cm-cursor")).toHaveLength(1);
  });

  it("refuses a change that would add a line", () => {
    const h = start("one");
    h.view().dispatch({ changes: { from: 3, insert: "\ntwo" } });
    expect(h.text()).toBe("one");
  });
});
