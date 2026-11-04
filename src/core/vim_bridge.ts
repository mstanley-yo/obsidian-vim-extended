import { MarkdownView, type App, type Plugin } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { CharSearchCommand } from "./char_search_command";
import { Emitter, type Unsubscribe } from "./emitter";
import type { VimAdapter, VimEditorView } from "./vim_types";

export interface CharSearchEvent {
  view: EditorView;
  /** The character of the f/F/t/T search that just ran, or null when the last command was not a char search. */
  char: string | null;
  /** Document offset of the Vim cursor; only meaningful when char is not null. */
  cursor: number;
}

export interface YankEvent {
  view: EditorView;
  text: string;
  /** Document offset of the selection head right before the yank command ran. */
  headBeforeCommand: number;
}

interface Attachment {
  detach(): void;
}

/**
 * The only module that knows how Obsidian exposes Vim: it finds every vim-enabled editor,
 * listens to the adapter and turns the raw events into the typed ones above.
 */
export class VimBridge {
  private readonly attachments = new Map<VimAdapter, Attachment>();
  private readonly charSearch = new Emitter<CharSearchEvent>();
  private readonly charSearchCommand = new CharSearchCommand();
  private readonly yank = new Emitter<YankEvent>();
  private warned = false;

  constructor(
    private readonly app: App,
    private readonly plugin: Plugin,
  ) {}

  start(): void {
    const sync = () => this.sync();
    const workspace = this.app.workspace;
    this.plugin.registerEvent(workspace.on("layout-change", sync));
    this.plugin.registerEvent(workspace.on("active-leaf-change", sync));
    this.plugin.registerEvent(workspace.on("file-open", sync));
    // Catches the adapter being recreated when Vim mode is toggled in the settings.
    this.plugin.registerDomEvent(document, "focusin", (e) => {
      if ((e.target as Element | null)?.closest?.(".cm-editor")) sync();
    });
    workspace.onLayoutReady(sync);
  }

  stop(): void {
    for (const attachment of this.attachments.values()) attachment.detach();
    this.attachments.clear();
  }

  onCharSearch(listener: (e: CharSearchEvent) => void): Unsubscribe {
    return this.charSearch.subscribe(listener);
  }

  onYank(listener: (e: YankEvent) => void): Unsubscribe {
    return this.yank.subscribe(listener);
  }

  private sync(): void {
    const live = new Map<VimAdapter, VimEditorView>();
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (!(leaf.view instanceof MarkdownView)) return;
      const view = (leaf.view.editor as unknown as { cm?: VimEditorView }).cm;
      if (view?.cm) live.set(view.cm, view);
    });
    for (const [adapter, attachment] of this.attachments) {
      if (live.has(adapter)) continue;
      attachment.detach();
      this.attachments.delete(adapter);
    }
    for (const [adapter, view] of live) {
      if (!this.attachments.has(adapter)) this.attachments.set(adapter, this.attach(adapter, view));
    }
  }

  private attach(adapter: VimAdapter, view: VimEditorView): Attachment {
    let lastChar: string | null = null;
    let headBeforeKey = view.state.selection.main.head;
    let keys: string[] = [];
    let commandDone = false;
    let completedKeys: string[] | null = null;
    let scheduled = false;

    // Runs after Vim finished processing the key and its operation, so dispatching is safe.
    const flush = () => {
      scheduled = false;
      if (!view.dom.isConnected) return;
      const completed = completedKeys;
      completedKeys = null;
      if (completed) {
        this.emitYankIfAny(adapter, view, completed, headBeforeKey);
        lastChar = this.emitCharSearch(adapter, view, completed, lastChar);
      }
    };
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(flush);
    };

    const onKeydown = () => {
      headBeforeKey = view.state.selection.main.head;
    };
    const onKeypress = (key: string) => {
      keys.push(key);
      if (commandDone) {
        completedKeys = keys;
        keys = [];
        commandDone = false;
      }
      schedule();
    };
    const onCommandDone = () => {
      commandDone = true;
      schedule();
    };

    view.contentDOM.addEventListener("keydown", onKeydown, true);
    adapter.on("vim-keypress", onKeypress as never);
    adapter.on("vim-command-done", onCommandDone as never);

    return {
      detach: () => {
        view.contentDOM.removeEventListener("keydown", onKeydown, true);
        adapter.off("vim-keypress", onKeypress as never);
        adapter.off("vim-command-done", onCommandDone as never);
        if (lastChar !== null) this.charSearch.emit({ view, char: null, cursor: 0 });
      },
    };
  }

  private emitCharSearch(
    adapter: VimAdapter,
    view: EditorView,
    keys: readonly string[],
    previous: string | null,
  ): string | null {
    // Entering insert mode (i, a, o, ...) is not a char search, so it clears the marks too.
    const insert = adapter.state.vim?.insertMode === true;
    const char = !insert && this.charSearchCommand.isCharSearch(keys) ? this.lastSearchedChar() : null;
    // A char search always re-emits (the cursor moved); only repeated clears are dropped.
    if (char === null && previous === null) return previous;
    this.charSearch.emit({
      view,
      char,
      cursor: char === null ? 0 : adapter.indexFromPos(adapter.getCursor("head")),
    });
    return char;
  }

  private lastSearchedChar(): string | null {
    const vim = window.CodeMirrorAdapter?.Vim;
    if (!vim?.getVimGlobalState_) {
      this.warnOnce("Vim.getVimGlobalState_ is missing; find highlight is inactive");
      return null;
    }
    return vim.getVimGlobalState_().lastCharacterSearch?.selectedCharacter || null;
  }

  private emitYankIfAny(
    adapter: VimAdapter,
    view: EditorView,
    keys: readonly string[],
    headBeforeCommand: number,
  ): void {
    if (adapter.state.vim?.insertMode) return;
    if (!keys.includes("y") && !keys.includes("Y")) return;
    const vim = window.CodeMirrorAdapter?.Vim;
    if (!vim) {
      this.warnOnce("window.CodeMirrorAdapter.Vim is missing; yank highlight is inactive");
      return;
    }
    const text = vim.getRegisterController().getRegister('"')?.toString();
    if (text) this.yank.emit({ view, text, headBeforeCommand });
  }

  private warnOnce(message: string): void {
    if (this.warned) return;
    this.warned = true;
    console.warn(`[vim-extended] ${message}`);
  }
}
