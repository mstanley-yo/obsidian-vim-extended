import { MarkdownView, type App, type Plugin } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { CharSearchCommand } from "./char_search_command";
import { DocumentPosition } from "./document_position";
import type { CharSearchResolver } from "./char_search_request";
import { Emitter, type Unsubscribe } from "./emitter";
import { LineCharSearch } from "./line_char_search";
import { VimCharSearchMotions } from "./vim_char_search_motions";
import { VimNoticeFilter, type NoticeLook } from "./vim_notice_filter";
import { VimVisualAction } from "./vim_visual_action";
import type { VisualActionHandler } from "./visual_action";
import type { VimAdapter, VimEditorView } from "./vim_types";

export interface CharSearchEvent {
  view: EditorView;
  /** The character of the f/F/t/T search that just ran, or null when the last command was not a char search. */
  char: string | null;
  /** Document offset of the Vim cursor; only meaningful when char is not null. */
  cursor: number;
}

export interface ModeChangeEvent {
  view: EditorView;
  /** The engine's mode name: normal, insert, visual or replace. */
  mode: string;
}

export interface KeypressEvent {
  view: EditorView;
  key: string;
}

export interface CommandDoneEvent {
  view: EditorView;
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
  private readonly modeChange = new Emitter<ModeChangeEvent>();
  private readonly keypress = new Emitter<KeypressEvent>();
  private readonly commandDone = new Emitter<CommandDoneEvent>();
  private readonly views = new WeakMap<VimAdapter, EditorView>();
  private readonly notices = new VimNoticeFilter();
  private readonly visualActions = new VimVisualAction((cm) => this.views.get(cm) ?? null);
  private readonly lineCharSearch = new LineCharSearch();
  private readonly charMotions = new VimCharSearchMotions(
    (cm) => this.views.get(cm) ?? null,
    () => this.charSearchResolver,
  );
  private charSearchResolver: CharSearchResolver = (request) => this.lineCharSearch.resolve(request);
  private charSearchInstalled = false;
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
    this.charSearchResolver = (request) => this.lineCharSearch.resolve(request);
  }

  /**
   * Makes f/F/t/T/;/, search with `resolver` instead of the cursor line. Unsubscribing restores
   * Vim's line-bound search. The engine mappings stay installed; they fall back to the line.
   */
  /**
   * Runs `handler` for a visual-mode key, after the engine has left visual mode. Unsubscribing makes the key do
   * nothing (the engine has no default for it).
   */
  registerVisualAction(keys: string, handler: VisualActionHandler): Unsubscribe {
    const vim = window.CodeMirrorAdapter?.Vim;
    const unsubscribe = vim ? this.visualActions.register(vim, keys, handler) : null;
    if (!unsubscribe) {
      this.warnOnce(`Vim action API is missing; visual ${keys} is inactive`);
      return () => {};
    }
    return unsubscribe;
  }

  registerCharSearch(resolver: CharSearchResolver): Unsubscribe {
    if (!this.charSearchInstalled) {
      const vim = window.CodeMirrorAdapter?.Vim;
      if (!vim || !this.charMotions.install(vim)) {
        this.warnOnce("Vim motion API is missing; char search stays on the line");
        return () => {};
      }
      this.charSearchInstalled = true;
    }
    this.charSearchResolver = resolver;
    return () => {
      this.charSearchResolver = (request) => this.lineCharSearch.resolve(request);
    };
  }

  onCharSearch(listener: (e: CharSearchEvent) => void): Unsubscribe {
    return this.charSearch.subscribe(listener);
  }

  /**
   * Changes Vim notices whose text matches `pattern` (for example "3 lines yanked") before they are shown:
   * "hidden" drops them, "plain" keeps them in the normal text colour instead of Vim's red.
   */
  styleNotices(pattern: RegExp, look: NoticeLook): Unsubscribe {
    return this.notices.add(pattern, look);
  }

  onYank(listener: (e: YankEvent) => void): Unsubscribe {
    return this.yank.subscribe(listener);
  }

  onModeChange(listener: (e: ModeChangeEvent) => void): Unsubscribe {
    return this.modeChange.subscribe(listener);
  }

  onKeypress(listener: (e: KeypressEvent) => void): Unsubscribe {
    return this.keypress.subscribe(listener);
  }

  onCommandDone(listener: (e: CommandDoneEvent) => void): Unsubscribe {
    return this.commandDone.subscribe(listener);
  }

  /** The adapter (`editor.cm.cm`) of the active Markdown editor, or null when there is none. */
  activeAdapter(): VimAdapter | null {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    return (view?.editor as unknown as { cm?: VimEditorView } | undefined)?.cm?.cm ?? null;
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
    this.views.set(adapter, view);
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
    const onModeChange = (e: { mode: string }) => this.modeChange.emit({ view, mode: e.mode });
    const onKeypress = (key: string) => {
      this.keypress.emit({ view, key });
      keys.push(key);
      if (commandDone) {
        completedKeys = keys;
        keys = [];
        commandDone = false;
      }
      schedule();
    };
    const onCommandDone = () => {
      this.commandDone.emit({ view });
      commandDone = true;
      schedule();
    };

    view.contentDOM.addEventListener("keydown", onKeydown, true);
    adapter.on("vim-keypress", onKeypress as never);
    adapter.on("vim-command-done", onCommandDone as never);
    adapter.on("vim-mode-change", onModeChange as never);
    const unwrapNotices = this.notices.wrap(adapter);

    return {
      detach: () => {
        view.contentDOM.removeEventListener("keydown", onKeydown, true);
        adapter.off("vim-keypress", onKeypress as never);
        adapter.off("vim-command-done", onCommandDone as never);
        adapter.off("vim-mode-change", onModeChange as never);
        unwrapNotices();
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
      cursor: char === null ? 0 : DocumentPosition.toOffset(view.state.doc, adapter.getCursor("head")),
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
