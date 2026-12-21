import type { Extension } from "@codemirror/state";
import type { MarkdownView, TFile } from "obsidian";
import type { Feature } from "../core/feature";
import type { VimEngine } from "../core/vim_engine";
import type { InlineTitleLocator } from "./inline_title_locator";
import type { TitleOutcome, TitleSessionOptions } from "./title_session";
import type { TitleVim } from "./title_vim";

/** The part of a title session the feature uses; TitleSession satisfies it. */
export interface TitleSessionLike {
  start(): void;
  focus(): void;
  close(): void;
}

export interface NoteTitleDeps {
  /** The note in the active pane, or null when the active pane is not a note. */
  activeNote: () => { file: TFile; view: MarkdownView } | null;
  locator: InlineTitleLocator;
  vim: TitleVim;
  rename: TitleSessionOptions["rename"];
  notify: (message: string) => void;
  /** Builds a session; a test passes a fake. */
  createSession: (options: TitleSessionOptions) => TitleSessionLike;
}

/** The action name in the engine. Obsidian's Vim has no `gt` mapping, so the key is free in notes. */
const ACTION = "noteTitleGo";
const KEYS = "gt";

/**
 * `gt` in a note opens the note's title for Vim editing. One session at a time. Installed once in the engine,
 * because the engine cannot remove an action; the toggle is a flag that `go` checks.
 */
export class NoteTitleFeature implements Feature {
  readonly id = "noteTitle" as const;
  private enabled = false;
  private session: TitleSessionLike | null = null;

  constructor(private readonly deps: NoteTitleDeps) {}

  /** Maps `gt` in normal mode of the note engine. Call once, when Vim is ready. */
  install(engine: VimEngine): void {
    engine.defineAction(ACTION, () => this.go(), KEYS);
  }

  extensions(): Extension[] {
    return [];
  }

  enable(): void {
    this.enabled = true;
  }

  disable(): void {
    this.enabled = false;
    this.session?.close();
  }

  private go(): void {
    if (!this.enabled) return;
    if (this.session) {
      this.session.focus();
      return;
    }
    const note = this.deps.activeNote();
    if (!note) return;
    const element = this.deps.locator.find(note.view);
    if (!element || !this.deps.locator.isShown()) {
      this.deps.notify("No inline title to edit. Turn on Show inline title in Obsidian's editor settings.");
      return;
    }
    const session = this.deps.createSession({
      file: note.file,
      element,
      vim: this.deps.vim,
      rename: this.deps.rename,
      notify: this.deps.notify,
      onEnd: (outcome) => this.ended(outcome, note.view),
    });
    this.session = session;
    try {
      session.start();
    } catch (e) {
      this.session = null;
      this.deps.notify(`Title editing failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private ended(outcome: TitleOutcome, view: MarkdownView): void {
    this.session = null;
    // After a commit the keys belong to the note again; after a blur the user has already clicked elsewhere.
    if (outcome.kind === "committed") view.editor.focus();
  }
}
