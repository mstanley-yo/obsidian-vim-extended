import { history } from "@codemirror/commands";
import { EditorSelection, EditorState, Prec } from "@codemirror/state";
import { EditorView, drawSelection } from "@codemirror/view";
import type { TFile } from "obsidian";
import type { RenameResult } from "./title_result";
import type { TitleVim } from "./title_vim";

/** How a session ended. A failed rename is reported through `notify` and is not an outcome of its own. */
export type TitleOutcome = { kind: "committed"; title: string } | { kind: "cancelled" };

export interface TitleSessionOptions {
  /** The note being renamed. Held for the whole session, so a note switch does not redirect the rename. */
  file: TFile;
  /** Obsidian's inline title element, hidden while the session runs. */
  element: HTMLElement;
  vim: TitleVim;
  rename: (file: TFile, title: string) => Promise<RenameResult>;
  notify: (message: string) => void;
  onEnd: (outcome: TitleOutcome) => void;
}

/**
 * One title editing session: a one-line CodeMirror editor with Vim, placed where the inline title is. It ends
 * once. `Esc` in normal mode commits and keeps the session open if the rename fails; losing focus commits, and
 * reverts if the rename fails, since a blur cannot wait for a fix.
 */
export class TitleSession {
  private view: EditorView | null = null;
  private host: HTMLElement | null = null;
  private original = "";
  private busy = false;
  private ended = false;

  constructor(private readonly options: TitleSessionOptions) {}

  start(): void {
    const { element, vim } = this.options;
    this.original = readTitle(element);
    const host = document.createElement("div");
    host.className = "vim-extended-title";
    copyFont(element, host);
    element.after(host);
    element.style.display = "none";
    this.host = host;
    try {
      const state = EditorState.create({
        doc: this.original,
        // Normal mode rests on the last character, as `$` would put it.
        selection: EditorSelection.cursor(Math.max(0, this.original.length - 1)),
        extensions: [
          vim.extension(),
          // Draws the line cursor for insert mode, with the blink; the note editor has it too.
          drawSelection(),
          // Vim's u reads CodeMirror's history; without it the title has no undo.
          history(),
          // A one-line title: a change that would add a line is refused.
          EditorState.transactionFilter.of((tr) => (tr.docChanged && tr.newDoc.lines > 1 ? [] : tr)),
          Prec.highest(
            EditorView.domEventHandlers({
              keydown: (event, view) => {
                if (event.key !== "Escape" || vim.mode(view) !== "normal") return false;
                event.preventDefault();
                void this.commit("escape");
                return true;
              },
            }),
          ),
          EditorView.domEventHandlers({
            blur: () => {
              void this.commit("blur");
              return false;
            },
          }),
        ],
      });
      this.view = new EditorView({ state, parent: host });
      this.view.focus();
    } catch (e) {
      this.cleanup();
      throw e;
    }
  }

  /** Moves the keyboard focus back into the title, if the session is open. */
  focus(): void {
    this.view?.focus();
  }

  /** Ends the session as a blur would: commit, or revert if the rename fails. */
  close(): void {
    void this.commit("blur");
  }

  private async commit(trigger: "escape" | "blur"): Promise<void> {
    if (this.ended || this.busy || !this.view) return;
    this.busy = true;
    const title = this.view.state.doc.toString().trim();
    const result = await this.options.rename(this.options.file, title);
    this.busy = false;
    if (this.ended) return;
    if (result.ok) {
      this.finish({ kind: "committed", title });
      return;
    }
    this.options.notify(result.reason);
    if (trigger === "escape") return; // stays open, so the user can fix the title
    this.finish({ kind: "cancelled" });
  }

  private finish(outcome: TitleOutcome): void {
    if (this.ended) return;
    this.ended = true;
    this.cleanup();
    this.options.onEnd(outcome);
  }

  /** Removes the editor and shows the inline title again. Runs before any blur it causes, so it cannot re-enter. */
  private cleanup(): void {
    this.ended = true;
    this.view?.destroy();
    this.host?.remove();
    this.view = null;
    this.host = null;
    this.options.element.style.display = "";
  }
}

function readTitle(element: HTMLElement): string {
  if (element instanceof HTMLInputElement) return element.value;
  return element.textContent ?? "";
}

/** Gives the editor the inline title's font, so the title looks the same while it is edited. */
function copyFont(from: HTMLElement, to: HTMLElement): void {
  const style = getComputedStyle(from);
  to.style.fontFamily = style.fontFamily;
  to.style.fontSize = style.fontSize;
  to.style.fontWeight = style.fontWeight;
  to.style.lineHeight = style.lineHeight;
  to.style.color = style.color;
}
